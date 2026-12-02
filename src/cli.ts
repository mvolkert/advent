import 'dotenv/config';
import { CALENDARS } from './calendars.js';
import { parseArgs } from './engine/config.js';
import { loadProfiles } from './engine/profiles.js';
import { filterCalendars, runSuite, scanQuizQuestions } from './engine/runner.js';
import type { RunOptions } from './types.js';

function printCalendarList(options: RunOptions): void {
  const filtered = filterCalendars(CALENDARS, {
    ...options,
    includeCaptcha: true,
    includeAccount: true,
  });
  console.log(`\nKuratierte Adventskalender 2026 (${filtered.length} Einträge):\n`);
  for (const cal of filtered) {
    const cats = cal.prizeCategories.join(', ');
    const captcha = cal.captchaType ? ` [${cal.captchaType}]` : '';
    const quiz = cal.hasQuiz ? ' [Quiz]' : '';
    const status = cal.enabledByDefault ? 'aktiv' : 'deaktiviert';
    console.log(
      `- ${cal.id.padEnd(18)} | ${cal.automationType.padEnd(16)} | ${cats.padEnd(22)} | ${status}${captcha}${quiz}`,
    );
    console.log(`  ${cal.name}: ${cal.url}`);
  }
  console.log('');
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));

  if (options.listOnly) {
    printCalendarList(options);
    return;
  }

  const profiles = loadProfiles(options.profilesFile, options.profileIds);
  if (profiles.length === 0) {
    throw new Error('Keine aktivierten Profile gefunden (enabled: true in profiles.json prüfen).');
  }

  const calendars = filterCalendars(CALENDARS, options);
  if (calendars.length === 0) {
    console.log('Keine Kalender entsprechen den aktuellen Filterkriterien.');
    return;
  }

  if (options.scanQuiz) {
    await scanQuizQuestions(calendars, options);
    return;
  }

  await runSuite(calendars, profiles, options);
}

main().catch((err) => {
  console.error(`\nFehler: ${(err as Error).message}`);
  process.exit(1);
});
