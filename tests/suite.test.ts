import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { detectCaptcha } from '../src/engine/captchaDetector.js';
import { parseArgs } from '../src/engine/config.js';
import { openAdventDoor } from '../src/engine/doorOpener.js';
import { clickSubmitButton, fillForms } from '../src/engine/formFiller.js';
import { HistoryManager, getTodayKey } from '../src/engine/history.js';
import { applyQuizAnswer, extractQuizFromPage, parseLlmJson } from '../src/engine/llmSolver.js';
import { loadProfiles } from '../src/engine/profiles.js';
import {
  loadCachedAnswer,
  saveCachedAnswer,
  saveScannedQuestions,
} from '../src/engine/quizCache.js';
import { handleRafflePress } from '../src/engine/rafflepress.js';
import type { Profile } from '../src/types.js';

test('HistoryManager records and persists participation per day/calendar/profile', () => {
  const dir = mkdtempSync(join(tmpdir(), 'advent-hist-'));
  try {
    const file = join(dir, 'history.json');
    const h1 = new HistoryManager(file);
    const today = getTodayKey(new Date('2026-12-02T12:00:00Z'));

    assert.equal(h1.isDone(today, 'basic-tutorials', 'ich'), false);
    h1.record(today, 'basic-tutorials', 'ich', 'submitted');
    assert.equal(h1.isDone(today, 'basic-tutorials', 'ich'), true);
    assert.equal(h1.isDone(today, 'basic-tutorials', 'mama'), false);

    // Reload from disk
    const h2 = new HistoryManager(file);
    assert.equal(h2.isDone(today, 'basic-tutorials', 'ich'), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parseLlmJson handles plain JSON and markdown-fenced JSON', () => {
  const plain = parseLlmJson(
    '{"answer":"24","optionIndex":1,"confidence":0.95,"reasoning":"Ein Adventskalender hat 24 Türchen."}',
  );
  assert.equal(plain.answer, '24');
  assert.equal(plain.optionIndex, 1);
  assert.equal(plain.confidence, 0.95);

  const fenced = parseLlmJson(
    '```json\n{"answer":"Berlin","optionIndex":0,"confidence":0.99,"reasoning":"Hauptstadt"}\n```',
  );
  assert.equal(fenced.answer, 'Berlin');
  assert.equal(fenced.optionIndex, 0);
});

test('loadProfiles loads profiles.example.json and filters by ID', () => {
  const examplePath = resolve('profiles.example.json');
  const active = loadProfiles(examplePath);
  assert.equal(active.length, 3); // geschwister1 has enabled: false

  const filtered = loadProfiles(examplePath, ['mama', 'geschwister1']);
  assert.equal(filtered.length, 2);
  assert.deepEqual(
    filtered.map((p) => p.id),
    ['mama', 'geschwister1'],
  );
});

test('Playwright E2E: formFiller, captchaDetector, and quiz extraction/apply on mock page', async () => {
  const html = `<!doctype html>
  <html lang="de">
  <head><meta charset="utf-8"><title>Mock Adventskalender</title></head>
  <body>
    <form id="advent-form">
      <fieldset>
        <legend>Wie viele Türchen hat ein klassischer Adventskalender?</legend>
        <label><input type="radio" name="quiz" value="12" /> 12 Türchen</label>
        <label><input type="radio" name="quiz" value="24" /> 24 Türchen</label>
        <label><input type="radio" name="quiz" value="31" /> 31 Türchen</label>
      </fieldset>

      <label for="anrede">Anrede</label>
      <select id="anrede" name="anrede">
        <option value="">Bitte wählen</option>
        <option value="herr">Herr</option>
        <option value="frau">Frau</option>
      </select>

      <label for="vorname">Vorname</label>
      <input id="vorname" name="vorname" type="text" />

      <label for="nachname">Nachname</label>
      <input id="nachname" name="nachname" type="text" />

      <label for="email">E-Mail</label>
      <input id="email" name="email" type="email" />

      <label for="strasse">Straße</label>
      <input id="strasse" name="strasse" type="text" />

      <label for="plz">PLZ</label>
      <input id="plz" name="plz" type="text" />

      <label for="ort">Ort</label>
      <input id="ort" name="ort" type="text" />

      <label><input id="tos" type="checkbox" /> Ich akzeptiere die Teilnahmebedingungen und Datenschutzbestimmungen.</label>
      <label><input id="nl" type="checkbox" /> Ja, ich möchte den Newsletter abonnieren.</label>

      <div class="g-recaptcha" data-sitekey="mock-key"></div>
    </form>
  </body>
  </html>`;

  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  assert(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}/`;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url);

    const profile: Profile = {
      id: 'mama',
      label: 'Mama',
      enabled: true,
      salutation: 'Frau',
      firstName: 'Erika',
      lastName: 'Mustermann',
      email: 'erika@example.com',
      street: 'Musterstraße',
      houseNumber: '12',
      zip: '10115',
      city: 'Berlin',
      birthDate: '03.11.1968',
    };

    const fillResult = await fillForms(page, profile);
    assert.equal(await page.locator('#anrede').inputValue(), 'frau');
    assert.equal(await page.locator('#vorname').inputValue(), 'Erika');
    assert.equal(await page.locator('#nachname').inputValue(), 'Mustermann');
    assert.equal(await page.locator('#email').inputValue(), 'erika@example.com');
    assert.equal(await page.locator('#strasse').inputValue(), 'Musterstraße 12');
    assert.equal(await page.locator('#plz').inputValue(), '10115');
    assert.equal(await page.locator('#ort').inputValue(), 'Berlin');
    assert.equal(await page.locator('#tos').isChecked(), true);
    assert.equal(await page.locator('#nl').isChecked(), false);
    assert(fillResult.filledFields.includes('email'));

    const captcha = await detectCaptcha(page);
    assert.equal(captcha.detected, true);
    assert.deepEqual(captcha.types, ['reCAPTCHA']);

    const quiz = await extractQuizFromPage(page);
    assert(quiz !== null);
    assert.match(quiz.question, /klassischer Adventskalender/);
    assert.equal(quiz.options.length, 3);

    const applied = await applyQuizAnswer(page, quiz, {
      answer: '24 Türchen',
      optionIndex: 1,
      confidence: 0.99,
      reasoning: 'Standard',
    });
    assert.equal(applied, true);
    assert.equal(await page.locator('input[type="radio"]').nth(1).isChecked(), true);
  } finally {
    await browser.close();
    server.close();
  }
});

test('Playwright E2E: doorOpener opens day 2 and formFiller ignores comment/footer/honeypot fields', async () => {
  const html = `<!doctype html>
  <html lang="de">
  <head><meta charset="utf-8"><title>Door & Scope Mock</title></head>
  <body>
    <button data-day="2" onclick="document.getElementById('door-form').style.display='block'">2</button>

    <form id="door-form" style="display:none">
      <label for="f-email">E-Mail</label>
      <input id="f-email" name="email" type="email" />
      <input id="f-hp" name="website" type="text" />
    </form>

    <form id="commentform">
      <input id="author" name="author" type="text" />
      <input id="comment-email" name="email" type="email" />
    </form>

    <footer>
      <input id="footer-nl" name="email" type="email" />
    </footer>
  </body>
  </html>`;

  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  assert(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}/`;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url);

    const door = await openAdventDoor(page, 'generic-test', 2);
    assert.equal(door.opened, true);

    const profile: Profile = {
      id: 'ich',
      label: 'Ich',
      enabled: true,
      salutation: 'Herr',
      firstName: 'Max',
      lastName: 'Mustermann',
      email: 'max@example.com',
      street: 'Musterstraße',
      houseNumber: '12',
      zip: '10115',
      city: 'Berlin',
      birthDate: '15.05.1995',
    };

    await fillForms(page, profile);
    assert.equal(await page.locator('#f-email').inputValue(), 'max@example.com');
    assert.equal(await page.locator('#f-hp').inputValue(), '');
    assert.equal(await page.locator('#comment-email').inputValue(), '');
    assert.equal(await page.locator('#footer-nl').inputValue(), '');
  } finally {
    await browser.close();
    server.close();
  }
});

test('Playwright E2E: handleRafflePress fills email, clicks visit actions, and skips surveys', async () => {
  const mainHtml = `<!doctype html>
  <html lang="de">
  <body>
    <iframe src="/?rafflepress_page=rafflepress_render&rafflepress_id=88"></iframe>
  </body>
  </html>`;

  const iframeHtml = `<!doctype html>
  <html lang="de">
  <body>
    <button id="use-email" onclick="document.getElementById('login-box').style.display='block'">Nutze deine E-Mail</button>
    <div id="login-box" style="display:none">
      <input type="text" placeholder="Name" />
      <input type="email" placeholder="E-Mail" />
      <input type="checkbox" />
    </div>
    <button id="visit-ig" onclick="document.getElementById('confirm-ig').style.display='inline-block'">Besuche uns auf Instagram +1</button>
    <button id="confirm-ig" style="display:none" onclick="this.setAttribute('data-confirmed','true')">Weiter</button>
    <button id="survey" onclick="this.setAttribute('data-clicked','true')">Schließe eine Umfrage ab +1</button>
  </body>
  </html>`;

  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (req.url?.includes('rafflepress_page=rafflepress_render')) {
      res.end(iframeHtml);
    } else {
      res.end(mainHtml);
    }
  });

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  assert(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}/`;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url);
    await page.waitForTimeout(300);

    const profile: Profile = {
      id: 'ich',
      label: 'Ich',
      enabled: true,
      salutation: 'Herr',
      firstName: 'Max',
      lastName: 'Mustermann',
      email: 'max@example.com',
      street: 'Musterstraße',
      houseNumber: '12',
      zip: '10115',
      city: 'Berlin',
      birthDate: '15.05.1995',
    };

    const res = await handleRafflePress(page, profile, { clickBonus: true, dryRun: true });
    assert(res !== null);
    assert.deepEqual(res.clicked, ['Besuche uns auf Instagram +1']);
    assert.deepEqual(res.skipped, ['Schließe eine Umfrage ab +1']);

    const rpFrame = page.frames().find((f) => f.url().includes('rafflepress_page=rafflepress_render'));
    assert(rpFrame !== undefined);
    assert.equal(await rpFrame.locator('input[type="email"]').inputValue(), 'max@example.com');
    assert.equal(await rpFrame.locator('#confirm-ig').getAttribute('data-confirmed'), 'true');
    assert.equal(await rpFrame.locator('#survey').getAttribute('data-clicked'), null);
  } finally {
    await browser.close();
    server.close();
  }
});

test('Playwright E2E: Altcha is detected and never auto-checked, fullname and rules are handled', async () => {
  const html = `<!doctype html>
  <html lang="de">
  <body>
    <form id="hwj-form">
      <input id="fullname" name="fullname" type="text" placeholder="Dein Vor- und Zuname" />
      <input id="mail" name="mail" type="email" placeholder="Deine E-Mail Adresse" />
      <input id="address_one" name="address_one" type="text" placeholder="Straße & Hausnummer" />
      <input id="altcha_checkbox_17659699" type="checkbox" />
      <label><input id="rules" name="rules" type="checkbox" /> Regeln akzeptieren</label>
      <input id="gw-submit" type="submit" value="Absenden" />
    </form>
  </body>
  </html>`;

  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  assert(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}/`;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url);

    const profile: Profile = {
      id: 'ich',
      label: 'Ich',
      enabled: true,
      salutation: 'Herr',
      firstName: 'Max',
      lastName: 'Mustermann',
      email: 'max@example.com',
      street: 'Musterstraße',
      houseNumber: '12',
      zip: '10115',
      city: 'Berlin',
      birthDate: '15.05.1995',
    };

    await fillForms(page, profile, { scopeSelector: 'form:has(#gw-submit)' });
    assert.equal(await page.locator('#fullname').inputValue(), 'Max Mustermann');
    assert.equal(await page.locator('#mail').inputValue(), 'max@example.com');
    assert.equal(await page.locator('#address_one').inputValue(), 'Musterstraße 12');
    assert.equal(await page.locator('#rules').isChecked(), true);
    assert.equal(await page.locator('#altcha_checkbox_17659699').isChecked(), false);

    const captcha = await detectCaptcha(page);
    assert.equal(captcha.detected, true);
    assert.deepEqual(captcha.types, ['Altcha']);
  } finally {
    await browser.close();
    server.close();
  }
});

test('Playwright E2E: persistent browser profile preserves localStorage across sessions', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'advent-persist-'));
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><body>ok</body></html>');
  });

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  assert(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}/`;

  try {
    const ctx1 = await chromium.launchPersistentContext(dir, { headless: true, locale: 'de-DE' });
    const p1 = ctx1.pages()[0] ?? (await ctx1.newPage());
    await p1.goto(url);
    await p1.evaluate(() => localStorage.setItem('advent_session', 'erika_logged_in'));
    await ctx1.close();

    const ctx2 = await chromium.launchPersistentContext(dir, { headless: true, locale: 'de-DE' });
    const p2 = ctx2.pages()[0] ?? (await ctx2.newPage());
    await p2.goto(url);
    const val = await p2.evaluate(() => localStorage.getItem('advent_session'));
    assert.equal(val, 'erika_logged_in');
    await ctx2.close();
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Playwright E2E: type="tel" inside country dropdown containing "Vatican City" fills phone instead of city', async () => {
  const html = `<!doctype html>
  <html lang="de">
  <body>
    <form>
      <label>
        <select><option>Holy See (Vatican City State)</option><option>Germany</option></select>
        <input id="FIELD_5" type="tel" />
      </label>
    </form>
  </body>
  </html>`;

  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  assert(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}/`;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url);

    const profile: Profile = {
      id: 'ich',
      label: 'Ich',
      enabled: true,
      salutation: 'Herr',
      firstName: 'Max',
      lastName: 'Mustermann',
      email: 'max@example.com',
      street: 'Musterstraße',
      houseNumber: '12',
      zip: '10115',
      city: 'Berlin',
      birthDate: '15.05.1995',
      phone: '+49 170 1234567',
    };

    const res = await fillForms(page, profile);
    assert.deepEqual(res.filledFields, ['phone']);
    assert.equal(await page.locator('#FIELD_5').inputValue(), '+49 170 1234567');
  } finally {
    await browser.close();
    server.close();
  }
});

test('quizCache saves scanned questions and reuses cached answers only for matching date', () => {
  const dir = mkdtempSync(join(tmpdir(), 'advent-qcache-'));
  try {
    const qFile = join(dir, 'quiz-questions.json');
    const aFile = join(dir, 'quiz-answers.json');

    saveScannedQuestions(qFile, '2026-12-02', [
      {
        calendarId: 'arosa-hotels',
        calendarName: 'A-ROSA Hotels',
        url: 'https://arosahotels.de/gewinnspiele/adventskalender.html',
        question: 'Wo liegt das A-ROSA Travemünde?',
        options: ['An der Ostsee', 'In den Alpen'],
        hasTextInput: false,
      },
    ]);

    saveCachedAnswer(aFile, '2026-12-02', 'arosa-hotels', {
      answer: 'An der Ostsee',
      optionIndex: 0,
      confidence: 0.99,
      reasoning: 'Travemünde liegt an der Ostsee.',
    });

    const hit = loadCachedAnswer(aFile, '2026-12-02', 'arosa-hotels');
    assert(hit !== null);
    assert.equal(hit.answer, 'An der Ostsee');
    assert.equal(hit.optionIndex, 0);
    assert.equal(hit.confidence, 1.0);

    // Different date or missing calendar must return null
    assert.equal(loadCachedAnswer(aFile, '2026-12-03', 'arosa-hotels'), null);
    assert.equal(loadCachedAnswer(aFile, '2026-12-02', 'teltarif'), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Playwright E2E: clickSubmitButton submits sweepstakes form and ignores footer submit', async () => {
  const html = `<!doctype html>
  <html lang="de">
  <body>
    <form id="win-form" onsubmit="event.preventDefault(); document.body.setAttribute('data-submitted', 'win');">
      <input type="email" name="email" />
      <button type="submit">Jetzt teilnehmen</button>
    </form>
    <footer>
      <form onsubmit="event.preventDefault(); document.body.setAttribute('data-submitted', 'footer');">
        <button type="submit">Absenden</button>
      </form>
    </footer>
  </body>
  </html>`;

  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  assert(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}/`;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url);
    const res = await clickSubmitButton(page);
    assert.equal(res.clicked, true);
    assert.equal(res.label, 'Jetzt teilnehmen');
    assert.equal(await page.evaluate(() => document.body.getAttribute('data-submitted')), 'win');
  } finally {
    await browser.close();
    server.close();
  }
});

test('parseArgs reads .env defaults and allows CLI flags to override them', () => {
  const opts = parseArgs(['--no-auto-submit', '--profiles', 'ich,mama'], {
    ADVENT_CATEGORIES: 'technik,urlaub',
    ADVENT_AUTO_SUBMIT: 'true',
    ADVENT_PERSISTENT: 'true',
    ADVENT_INCLUDE_CAPTCHA: 'true',
    ADVENT_CLICK_BONUS: 'false',
  });

  assert.deepEqual(opts.categories, ['technik', 'urlaub']);
  assert.equal(opts.autoSubmit, false); // overridden by --no-auto-submit
  assert.equal(opts.persistent, true);
  assert.equal(opts.includeCaptcha, true);
  assert.equal(opts.clickBonus, false);
  assert.deepEqual(opts.profileIds, ['ich', 'mama']);
});
