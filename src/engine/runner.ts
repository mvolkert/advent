import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type BrowserContext } from 'playwright';
import type { CalendarEntry, CaptchaDetection, Profile, RunOptions } from '../types.js';
import { detectCaptcha } from './captchaDetector.js';
import { dismissCookieBanner } from './cookieBanner.js';
import { openAdventDoor } from './doorOpener.js';
import { clickSubmitButton, fillForms } from './formFiller.js';
import { HistoryManager, getTodayKey } from './history.js';
import { promptHuman } from './hitl.js';
import { applyQuizAnswer, extractQuizFromPage, solveQuizWithLlm } from './llmSolver.js';
import {
  loadCachedAnswer,
  saveCachedAnswer,
  saveScannedQuestions,
  type ScannedQuizEntry,
} from './quizCache.js';
import { handleRafflePress } from './rafflepress.js';

export function filterCalendars(calendars: CalendarEntry[], options: RunOptions): CalendarEntry[] {
  return calendars.filter((cal) => {
    if (options.calendarIds && options.calendarIds.length > 0) {
      return options.calendarIds.includes(cal.id);
    }
    if (!cal.enabledByDefault) {
      if (cal.automationType === 'account-required' && !options.includeAccount) return false;
      if (cal.automationType !== 'account-required') return false;
    }
    if (cal.automationType === 'hitl-captcha' && !options.includeCaptcha) {
      return false;
    }
    if (cal.automationType === 'account-required' && !options.includeAccount) {
      return false;
    }
    if (options.categories && options.categories.length > 0) {
      return cal.prizeCategories.some((c) => options.categories!.includes(c));
    }
    return true;
  });
}

interface PageProcessState {
  filledCount: number;
  quizFound: boolean;
  quizAnswered: boolean;
  captcha: CaptchaDetection;
}

async function processPageOnce(
  page: import('playwright').Page,
  profile: Profile,
  options: RunOptions,
  calendarId: string,
  dateKey: string,
  scopeSelector?: string,
): Promise<PageProcessState> {
  const rpResult = await handleRafflePress(page, profile, {
    clickBonus: options.clickBonus,
    dryRun: options.dryRun,
  });
  if (rpResult) {
    console.log(
      `  [RafflePress] Geklickte Bonus-Aktionen: [${rpResult.clicked.join(', ') || 'keine'}] | Übersprungen: [${rpResult.skipped.join(', ') || 'keine'}]`,
    );
  }

  const quiz = await extractQuizFromPage(page);
  let quizAnswered = false;
  if (quiz) {
    console.log(`  [Quiz] Gefunden: "${quiz.question}"`);
    const cached = loadCachedAnswer(options.quizAnswersFile, dateKey, calendarId);
    if (cached) {
      console.log(`  [Quiz-Cache] Antwort: "${cached.answer}" — ${cached.reasoning}`);
      quizAnswered = await applyQuizAnswer(page, quiz, cached);
      if (!quizAnswered) {
        console.log('  [Quiz-Cache] Element nicht gefunden -> bitte manuell prüfen.');
      }
    } else {
      try {
        const llmAnswer = await solveQuizWithLlm(quiz);
        if (llmAnswer) {
          console.log(
            `  [LLM] Antwort: "${llmAnswer.answer}" (Konfidenz: ${llmAnswer.confidence.toFixed(2)}) — ${llmAnswer.reasoning}`,
          );
          if (llmAnswer.confidence >= 0.7) {
            saveCachedAnswer(options.quizAnswersFile, dateKey, calendarId, llmAnswer);
          }
          quizAnswered = await applyQuizAnswer(page, quiz, llmAnswer);
          if (!quizAnswered) {
            console.log('  [LLM] Konfidenz < 0.7 oder Element nicht gefunden -> bitte manuell prüfen.');
          }
        } else {
          console.log(
            '  [LLM] Kein API-Key & keine Cache-Antwort -> nutze `npm run scan-quiz` oder beantworte manuell.',
          );
        }
      } catch (err) {
        console.log(`  [LLM] Fehler bei Beantwortung: ${(err as Error).message}`);
      }
    }
  }

  const fillResult = await fillForms(page, profile, { scopeSelector });
  console.log(
    `  [Formular] Ausgefüllt: [${fillResult.filledFields.join(', ') || 'keine'}] | Checkboxen: ${fillResult.checkedBoxes.length}`,
  );

  const captcha = await detectCaptcha(page);
  if (captcha.detected) {
    console.log(`  [CAPTCHA] Erkannt: ${captcha.types.join(', ')} -> bitte manuell im Browser lösen.`);
  }

  return {
    filledCount: fillResult.filledFields.length,
    quizFound: quiz !== null,
    quizAnswered,
    captcha,
  };
}

export async function runSuite(
  calendars: CalendarEntry[],
  profiles: Profile[],
  options: RunOptions,
): Promise<void> {
  const today = getTodayKey();
  const history = new HistoryManager(options.historyFile);

  console.log(`\nStarte Adventskalender-Suite (${today})`);
  console.log(`Profile: ${profiles.map((p) => `${p.label} (${p.id})`).join(', ')}`);
  console.log(
    `Kalender: ${calendars.length} ausgewählt | Browser-Modus: ${
      options.persistent ? `Persistent (${options.browserProfilesDir})` : 'Temporär'
    }${options.dryRun ? ' [DRY-RUN]' : ''}\n`,
  );

  const browser: Browser | null = options.persistent
    ? null
    : await chromium.launch({ headless: options.headless });

  try {
    let aborted = false;

    for (const profile of profiles) {
      if (aborted) break;
      console.log(`\n=== Profil: ${profile.label} (${profile.email}) ===`);

      let context: BrowserContext;
      if (options.persistent) {
        const safeId = profile.id.replace(/[^a-zA-Z0-9_-]/g, '_');
        const userDataDir = join(options.browserProfilesDir, safeId);
        mkdirSync(userDataDir, { recursive: true });
        console.log(`  [Browser-Profil] ${userDataDir}`);
        context = await chromium.launchPersistentContext(userDataDir, {
          headless: options.headless,
          locale: 'de-DE',
        });
      } else {
        context = await browser!.newContext({ locale: 'de-DE' });
      }

      const page = context.pages()[0] ?? (await context.newPage());

      try {
        for (const cal of calendars) {
          if (aborted) break;

          if (!options.dryRun && history.isDone(today, cal.id, profile.id)) {
            console.log(`  [Übersprungen] ${cal.name} bereits heute für ${profile.label} eingetragen.`);
            continue;
          }

          console.log(`\n-> ${cal.name} (${cal.url})`);
          try {
            await page.goto(cal.url, { waitUntil: 'domcontentloaded', timeout: 25000 });
            await page.waitForTimeout(1200);
            await dismissCookieBanner(page);

            const doorResult = await openAdventDoor(page, cal.id, options.day);
            console.log(`  [Türchen ${options.day}] ${doorResult.detail}`);
            if (doorResult.opened) {
              await dismissCookieBanner(page);
            }

            const state = await processPageOnce(
              page,
              profile,
              options,
              cal.id,
              today,
              doorResult.formScopeSelector,
            );

            if (options.dryRun) {
              console.log('  [Dry-Run] Keine Absendung / kein HITL-Stopp.');
              continue;
            }

            if (options.autoSubmit) {
              if (state.captcha.detected) {
                console.log('  [Auto-Submit] Übersprungen wegen CAPTCHA -> HITL aktiv.');
              } else if (state.quizFound && !state.quizAnswered) {
                console.log('  [Auto-Submit] Übersprungen wegen unbeantworteter Quizfrage -> HITL aktiv.');
              } else if (state.filledCount === 0) {
                console.log('  [Auto-Submit] Übersprungen (keine Formularfelder erkannt) -> HITL aktiv.');
              } else {
                const submitRes = await clickSubmitButton(page, {
                  scopeSelector: doorResult.formScopeSelector,
                });
                const postCaptcha = await detectCaptcha(page);
                if (submitRes.clicked && !postCaptcha.detected) {
                  console.log(`  [Auto-Submit] Abgesendet ("${submitRes.label}").`);
                  history.record(today, cal.id, profile.id, 'submitted');
                  continue;
                }
                if (postCaptcha.detected) {
                  console.log(
                    `  [Auto-Submit] CAPTCHA nach Klick aufgetaucht (${postCaptcha.types.join(', ')}) -> HITL aktiv.`,
                  );
                } else {
                  console.log('  [Auto-Submit] Kein Absenden-Button gefunden -> HITL aktiv.');
                }
              }
            }

            // Interactive HITL loop so the user can click today's door and press [r] to refill
            while (true) {
              const action = await promptHuman(
                `${cal.name} für ${profile.label}: Prüfen & absenden im Browser (oder [r]/[b] nach manuellem Klick).`,
              );
              if (action === 'refill') {
                await dismissCookieBanner(page);
                await processPageOnce(page, profile, options, cal.id, today, doorResult.formScopeSelector);
                continue;
              }
              if (action === 'bonus') {
                const rp = await handleRafflePress(page, profile, {
                  clickBonus: true,
                  dryRun: options.dryRun,
                });
                console.log(
                  rp
                    ? `  [RafflePress] Geklickt: [${rp.clicked.join(', ') || 'keine'}]`
                    : '  [RafflePress] Kein RafflePress-Widget gefunden.',
                );
                continue;
              }
              if (action === 'done') {
                history.record(today, cal.id, profile.id, 'submitted');
                break;
              }
              if (action === 'skip') {
                history.record(today, cal.id, profile.id, 'skipped');
                break;
              }
              if (action === 'quit') {
                aborted = true;
                break;
              }
            }
          } catch (err) {
            const msg = (err as Error).message;
            console.error(`  [Fehler] ${cal.name}: ${msg}`);
            if (!options.dryRun) {
              history.record(today, cal.id, profile.id, 'error', msg);
            }
          }
        }
      } finally {
        await context.close();
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

/**
 * Scans quiz-enabled calendars once in headless Chromium and saves today's
 * questions into `data/quiz-questions.json` so Antigravity (or the user) can
 * populate `data/quiz-answers.json` without needing any external LLM API key.
 */
export async function scanQuizQuestions(
  calendars: CalendarEntry[],
  options: RunOptions,
): Promise<void> {
  const today = getTodayKey();
  const targets = calendars.filter((c) => c.hasQuiz);
  const scanList = targets.length > 0 ? targets : calendars;

  console.log(`\nScanne Tagesfragen (${today}, Tag ${options.day}) für ${scanList.length} Kalender...\n`);

  const browser = await chromium.launch({ headless: true });
  const found: ScannedQuizEntry[] = [];

  try {
    const context = await browser.newContext({ locale: 'de-DE' });
    const page = await context.newPage();

    for (const cal of scanList) {
      console.log(`-> ${cal.name} (${cal.url})`);
      try {
        await page.goto(cal.url, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await page.waitForTimeout(1200);
        await dismissCookieBanner(page);
        await openAdventDoor(page, cal.id, options.day);
        await page.waitForTimeout(800);

        const quiz = await extractQuizFromPage(page);
        if (quiz) {
          console.log(`   [Gefunden] "${quiz.question}" (${quiz.options.length} Optionen)`);
          found.push({
            calendarId: cal.id,
            calendarName: cal.name,
            url: page.url(),
            question: quiz.question,
            options: quiz.options.map((o) => o.label),
            hasTextInput: quiz.hasTextInput,
          });
        } else {
          console.log('   [Keine Quizfrage erkannt]');
        }
      } catch (err) {
        console.log(`   [Übersprungen] ${(err as Error).message.slice(0, 100)}`);
      }
    }
  } finally {
    await browser.close();
  }

  saveScannedQuestions(options.quizQuestionsFile, today, found);
  console.log(`\n${found.length} Tagesfrage(n) gespeichert in: ${options.quizQuestionsFile}`);
  console.log(
    `Schreibe jetzt im Chat an Antigravity: "Beantworte die Fragen in data/quiz-questions.json" — danach nutzt \`npm run advent\` automatisch data/quiz-answers.json für alle Profile!`,
  );
}
