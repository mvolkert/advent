import type { Frame, Page } from 'playwright';
import type { BonusActionResult, Profile } from '../types.js';

const VISIT_ACTION_RE =
  /(besuche\s+uns|besuche\s+unseren|visit\s+us|folge\s+uns|follow\s+us)/i;
const SKIP_ACTION_RE =
  /(umfrage|survey|verdiene|geld|kommentar|comment|freunde\s+einladen|refer|teilt|share)/i;
const CONFIRM_BTN_RE = /^(weiter|continue|bestätigen|fertig|i\s+visited|speichern)$/i;

function findRafflePressFrame(page: Page): Frame | null {
  for (const frame of page.frames()) {
    if (frame.url().includes('rafflepress_page=rafflepress_render')) {
      return frame;
    }
  }
  return null;
}

/**
 * Handles RafflePress giveaway iframes: clicks "Nutze deine E-Mail",
 * fills name/email inside the widget, and optionally clicks safe
 * "Besuche uns auf ..." / "Folge uns auf ..." bonus actions while
 * closing any spawned social tabs immediately and skipping surveys.
 */
export async function handleRafflePress(
  page: Page,
  profile: Profile,
  options: { clickBonus: boolean; dryRun: boolean },
): Promise<BonusActionResult | null> {
  const rpFrame = findRafflePressFrame(page);
  if (!rpFrame) {
    return null;
  }

  const result: BonusActionResult = { clicked: [], skipped: [] };

  // 1. Click "Nutze deine E-Mail" if visible and fill widget login inputs
  try {
    const emailBtn = rpFrame.locator('button:has-text("Nutze deine E-Mail"), button:has-text("Use Your Email")').first();
    if (await emailBtn.isVisible({ timeout: 1000 })) {
      await emailBtn.click({ force: true });
      await page.waitForTimeout(400);
    }

    const nameInput = rpFrame
      .locator('input[placeholder*="Name" i], input[name*="name" i]')
      .first();
    if (await nameInput.isVisible({ timeout: 500 })) {
      await nameInput.fill(`${profile.firstName} ${profile.lastName}`.trim());
    }

    const emailInput = rpFrame.locator('input[type="email"], input[placeholder*="E-Mail" i]').first();
    if (await emailInput.isVisible({ timeout: 500 })) {
      await emailInput.fill(profile.email);
    }

    const checkbox = rpFrame.locator('input[type="checkbox"]').first();
    if (await checkbox.isVisible({ timeout: 500 }) && !(await checkbox.isChecked())) {
      await checkbox.check({ force: true });
    }

    if (!options.dryRun) {
      const enterBtn = rpFrame
        .locator('button:has-text("Teilnehmen"), button:has-text("Enter"), button[type="submit"]')
        .first();
      if (await enterBtn.isVisible({ timeout: 400 })) {
        await enterBtn.click({ force: true });
        await page.waitForTimeout(800);
      }
    }
  } catch {
    // Widget might already be logged in or use a slightly different layout
  }

  if (!options.clickBonus) {
    return result;
  }

  // 2. Click "Besuche uns auf ..." / "Folge uns auf ..." bonus buttons
  const buttons = await rpFrame.locator('button, a[role="button"]').all();
  for (const btn of buttons) {
    let text = '';
    try {
      if (!(await btn.isVisible())) continue;
      text = ((await btn.innerText()) ?? '').replace(/\s+/g, ' ').trim();
    } catch {
      continue;
    }

    if (!text) continue;

    if (SKIP_ACTION_RE.test(text)) {
      result.skipped.push(text);
      continue;
    }

    if (!VISIT_ACTION_RE.test(text)) {
      continue;
    }

    try {
      const popupPromise = page
        .context()
        .waitForEvent('page', { timeout: 1500 })
        .catch(() => null);

      await btn.click({ force: true });
      const popup = await popupPromise;
      if (popup) {
        await popup.close().catch(() => {});
      }

      await page.waitForTimeout(300);

      // Click confirmation button if revealed (e.g. "Weiter" / "Continue")
      const allBtns = await rpFrame.locator('button').all();
      for (const cBtn of allBtns) {
        try {
          if (!(await cBtn.isVisible())) continue;
          const cTxt = ((await cBtn.innerText()) ?? '').replace(/\s+/g, ' ').trim();
          if (CONFIRM_BTN_RE.test(cTxt)) {
            await cBtn.click({ force: true });
            await page.waitForTimeout(300);
            break;
          }
        } catch {
          // Ignore
        }
      }

      result.clicked.push(text);
    } catch {
      result.skipped.push(text);
    }
  }

  return result;
}
