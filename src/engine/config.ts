import { resolve } from 'node:path';
import type { PrizeCategory, RunOptions } from '../types.js';

const VALID_CATEGORIES = new Set<PrizeCategory>(['technik', 'urlaub', 'essen', 'mix']);

function envBool(env: NodeJS.ProcessEnv, key: string, fallback: boolean): boolean {
  const raw = env[key]?.trim().toLowerCase();
  if (!raw) return fallback;
  if (['true', '1', 'yes', 'ja', 'on'].includes(raw)) return true;
  if (['false', '0', 'no', 'nein', 'off'].includes(raw)) return false;
  return fallback;
}

function envList(env: NodeJS.ProcessEnv, key: string): string[] | undefined {
  const raw = env[key]?.trim();
  if (!raw) return undefined;
  const items = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length > 0 ? items : undefined;
}

export function printHelp(): void {
  console.log(`
Adventskalender-Gewinnspiel-Suite (Playwright + Multi-Profil + HITL + LLM)

Verwendung:
  npm run list                                   Kuratierte Kalender anzeigen
  npm run scan-quiz                              Tagesfragen einsammeln (ohne API-Key nutzbar)
  npm run advent -- [Optionen]                   Suite interaktiv starten

Optionen (Standardwerte auch über .env per ADVENT_* setzbar):
  --list                   Alle kuratierten Kalender mit Kategorien auflisten
  --scan-quiz              Quizfragen in data/quiz-questions.json speichern
  --category <a,b>         Filtern nach: technik, urlaub, essen, mix
  --profiles <id1,id2>     Nur bestimmte Profile aus profiles.json nutzen
  --calendar <id1,id2>     Nur bestimmte Kalender-IDs ausführen
  --day <1-24>             Türchen-Tag überschreiben (Standard: heutiger Tag)
  --no-bonus               Keine automatischen "Besuche uns auf..."-Klicks (RafflePress)
  --persistent             Persistente Browser-Profile pro Person (Logins/Cookies bleiben erhalten)
  --no-persistent          Persistente Profile für diesen Lauf deaktivieren
  --browser-profiles-dir   Verzeichnis für persistente Profile (Standard: ./data/browser-profiles)
  --auto-submit            Formulare ohne CAPTCHA automatisch absenden (HITL nur bei Bedarf)
  --no-auto-submit         Automatisches Absenden für diesen Lauf deaktivieren
  --include-captcha        Auch Kalender mit CAPTCHA einbeziehen (HITL)
  --include-account        Auch Kalender mit Account-/App-Pflicht einbeziehen
  --dry-run                Nur öffnen & Formulare testen, ohne HITL/History
  --headless               Browser ohne sichtbares Fenster starten (nur sinnvoll für --dry-run)
  --profiles-file <pfad>   Abweichende Profildatei (Standard: ./profiles.json)
  --help                   Diese Hilfe anzeigen
`);
}

export function parseArgs(argv: string[], env: NodeJS.ProcessEnv = process.env): RunOptions {
  const envCats = envList(env, 'ADVENT_CATEGORIES')
    ?.map((c) => c.toLowerCase() as PrizeCategory)
    .filter((c) => VALID_CATEGORIES.has(c));

  const opts: RunOptions = {
    listOnly: false,
    categories: envCats && envCats.length > 0 ? envCats : undefined,
    profileIds: envList(env, 'ADVENT_PROFILES'),
    calendarIds: envList(env, 'ADVENT_CALENDARS'),
    includeCaptcha: envBool(env, 'ADVENT_INCLUDE_CAPTCHA', false),
    includeAccount: envBool(env, 'ADVENT_INCLUDE_ACCOUNT', false),
    dryRun: envBool(env, 'ADVENT_DRY_RUN', false),
    headless: envBool(env, 'ADVENT_HEADLESS', false),
    day: new Date().getDate(),
    clickBonus: envBool(env, 'ADVENT_CLICK_BONUS', true),
    persistent: envBool(env, 'ADVENT_PERSISTENT', false),
    browserProfilesDir: resolve(env.ADVENT_BROWSER_PROFILES_DIR || 'data/browser-profiles'),
    autoSubmit: envBool(env, 'ADVENT_AUTO_SUBMIT', false),
    scanQuiz: false,
    quizQuestionsFile: resolve('data/quiz-questions.json'),
    quizAnswersFile: resolve('data/quiz-answers.json'),
    profilesFile: resolve(env.ADVENT_PROFILES_FILE || 'profiles.json'),
    historyFile: resolve('data/history.json'),
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else if (arg === '--list') {
      opts.listOnly = true;
    } else if (arg === '--scan-quiz') {
      opts.scanQuiz = true;
    } else if (arg === '--include-captcha') {
      opts.includeCaptcha = true;
    } else if (arg === '--include-account') {
      opts.includeAccount = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--headless') {
      opts.headless = true;
    } else if (arg === '--no-bonus') {
      opts.clickBonus = false;
    } else if (arg === '--persistent') {
      opts.persistent = true;
    } else if (arg === '--no-persistent') {
      opts.persistent = false;
    } else if (arg === '--auto-submit') {
      opts.autoSubmit = true;
    } else if (arg === '--no-auto-submit') {
      opts.autoSubmit = false;
    } else if (arg === '--browser-profiles-dir' && argv[i + 1]) {
      opts.browserProfilesDir = resolve(argv[++i]);
    } else if (arg === '--day' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 31) {
        opts.day = parsed;
      }
    } else if (arg === '--category' && argv[i + 1]) {
      const cats = argv[++i]
        .split(',')
        .map((c) => c.trim().toLowerCase() as PrizeCategory)
        .filter((c) => VALID_CATEGORIES.has(c));
      opts.categories = cats;
    } else if (arg === '--profiles' && argv[i + 1]) {
      opts.profileIds = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg === '--calendar' && argv[i + 1]) {
      opts.calendarIds = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg === '--profiles-file' && argv[i + 1]) {
      opts.profilesFile = resolve(argv[++i]);
    }
  }

  return opts;
}
