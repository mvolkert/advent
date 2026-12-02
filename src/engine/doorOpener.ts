import type { Frame, Page } from 'playwright';
import type { DoorOpenResult } from '../types.js';

async function tryClick(
  page: Page,
  scope: Page | Frame,
  selector: string,
  timeout = 1200,
): Promise<boolean> {
  try {
    const loc = scope.locator(selector).first();
    if (await loc.isVisible({ timeout })) {
      const target = await loc.getAttribute('target').catch(() => null);
      const href = await loc.getAttribute('href').catch(() => null);
      if (target === '_blank' && href && !href.startsWith('#') && !href.startsWith('javascript:')) {
        const nextUrl = new URL(href, page.url()).toString();
        await page.goto(nextUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
        return true;
      }
      await loc.click({ force: true, timeout: 2000 });
      return true;
    }
  } catch {
    // Ignore missing or detached element
  }
  return false;
}

/**
 * Opens today's advent door using verified site-specific selectors when available,
 * falling back to generic door heuristics across the page and accessible iframes.
 */
export async function openAdventDoor(
  page: Page,
  calendarId: string,
  day: number,
): Promise<DoorOpenResult> {
  const dayStr = String(day);

  switch (calendarId) {
    case 'basic-tutorials': {
      if (await tryClick(page, page, `a[href*="adventskalender-2026-tuer-${dayStr}"]`)) {
        await page.waitForTimeout(1500);
        return { opened: true, detail: `Türchen ${dayStr} Artikel geöffnet` };
      }
      break;
    }
    case 'allround-pc': {
      if (await tryClick(page, page, `li.apc-door[data-day="${dayStr}"] a, li.apc-door[data-day="${dayStr}"]`)) {
        await page.waitForTimeout(1200);
        return { opened: true, detail: `Allround-PC Türchen ${dayStr} geklickt` };
      }
      break;
    }
    case 'hardware-journal': {
      if (await tryClick(page, page, `a[href*="/adventskalender-2026?start=${dayStr}"]`)) {
        await page.waitForTimeout(1200);
        await tryClick(
          page,
          page,
          'a:has-text("Hier geht es zum Teilnahmeformular"), a:has-text("zum Teilnahmeformular")',
          1500,
        );
        await page.waitForTimeout(1500);
        return {
          opened: true,
          detail: `Hardware-Journal Türchen ${dayStr} -> Teilnahmeformular geöffnet`,
          formScopeSelector: 'form:has(#gw-submit)',
        };
      }
      break;
    }
    case 'computerbild': {
      if (await tryClick(page, page, `a:text-is("${dayStr}")`)) {
        await page.waitForTimeout(1500);
        return { opened: true, detail: `ComputerBILD Türchen ${dayStr} geöffnet` };
      }
      break;
    }
    case 'faz-selection': {
      if (await tryClick(page, page, 'button.ak26-today-btn, button.hotspot.is-today')) {
        await page.waitForTimeout(1200);
        return {
          opened: true,
          detail: 'FAZ Selection heutiges Türchen geöffnet',
          formScopeSelector: '#formid_12_email',
        };
      }
      break;
    }
    case 'arosa-hotels': {
      const tile = page.locator('button.win-calendar-tile').filter({
        hasText: new RegExp(`^\\s*${dayStr}\\s*$`),
      });
      try {
        if (await tile.first().isVisible({ timeout: 1200 })) {
          await tile.first().click({ force: true });
          await page.waitForTimeout(1200);
          return { opened: true, detail: `A-ROSA Türchen ${dayStr} geöffnet` };
        }
      } catch {
        // Fallback below
      }
      break;
    }
    case 'hoerzu': {
      const link = page.locator('a[href*="/gewinnspiele/hoerzu/detail-"]').filter({
        hasText: new RegExp(`^\\s*${dayStr}\\s*$`),
      });
      try {
        if (await link.first().isVisible({ timeout: 1200 })) {
          await link.first().click({ force: true });
          await page.waitForTimeout(1500);
          await tryClick(page, page, 'a:has-text("JETZT GEWINNEN"), button:has-text("JETZT GEWINNEN")');
          await page.waitForTimeout(1200);
          return { opened: true, detail: `HÖRZU Türchen ${dayStr} geöffnet` };
        }
      } catch {
        // Fallback below
      }
      break;
    }
    case 'inside-digital': {
      if (
        await tryClick(
          page,
          page,
          `a.ak-door.active, a[href*="/adventskalender/${dayStr}-dezember-2026"]`,
        )
      ) {
        await page.waitForTimeout(1500);
        return {
          opened: true,
          detail: `inside-digital Türchen ${dayStr} geöffnet`,
          formScopeSelector: 'form:has(#ih-nl-subscribe-ak-door-email)',
        };
      }
      break;
    }
    case 'aldi-nord':
    case 'aldi-sued': {
      if (await tryClick(page, page, `a.nlbutton, a:text-is("${dayStr}")`)) {
        await page.waitForTimeout(1500);
        return { opened: true, detail: `ALDI Türchen ${dayStr} geöffnet` };
      }
      break;
    }
    case 'dallmayr': {
      return {
        opened: false,
        detail: 'Direktformular auf Seite (kein Türchen-Klick nötig)',
        formScopeSelector: 'form:has([name*="adventLotteryForm"])',
      };
    }
    case 'teltarif': {
      return {
        opened: false,
        detail: 'Quiz & Formular direkt auf der Seite',
      };
    }
  }

  // Generic heuristic fallback across main page and accessible iframes
  const genericSelectors = [
    `[data-day="${dayStr}"]`,
    `[data-door="${dayStr}"]`,
    'button.is-today',
    'a.ak-door.active',
    'button:has-text("Heutiges Türchen öffnen")',
    'a:has-text("Jetzt Türchen öffnen")',
    `a[href*="tuer-${dayStr}"]`,
    `a[href*="tuerchen-${dayStr}"]`,
    `a[href*="${dayStr}-dezember"]`,
    `a[href*="start=${dayStr}"]`,
    `button:text-is("${dayStr}")`,
    `a:text-is("${dayStr}")`,
  ];

  const scopes: Array<Page | Frame> = [page, ...page.frames().filter((f) => f !== page.mainFrame())];
  for (const scope of scopes) {
    for (const sel of genericSelectors) {
      if (await tryClick(page, scope, sel, 400)) {
        await page.waitForTimeout(1200);
        return { opened: true, detail: `Heuristik-Klick (${sel})` };
      }
    }
  }

  return { opened: false, detail: 'Kein Türchen-Element erkannt (evtl. direkt Formular sichtbar)' };
}
