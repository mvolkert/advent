import type { Page } from 'playwright';

const CONSENT_SELECTORS = [
  // Usercentrics
  '[data-testid="uc-accept-all-button"]',
  'button:has-text("Alle akzeptieren")',
  'button:has-text("Alles akzeptieren")',
  // OneTrust
  '#onetrust-accept-btn-handler',
  // Cookiebot
  '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
  // Borlabs
  '[data-cookie-accept-all]',
  // Generic German CMP buttons
  'button:has-text("Akzeptieren und weiter")',
  'button:has-text("Zustimmen")',
  'button:has-text("Einverstanden")',
  'button:has-text("Alle Cookies akzeptieren")',
];

/**
 * Best-effort dismissal of common German cookie consent banners.
 * Uses short timeouts so pages without banners never stall.
 */
export async function dismissCookieBanner(page: Page): Promise<boolean> {
  const scopes = [page, ...page.frames()];
  for (const scope of scopes) {
    for (const selector of CONSENT_SELECTORS) {
      try {
        const btn = scope.locator(selector).first();
        if (await btn.isVisible({ timeout: 250 })) {
          await btn.click({ timeout: 1000 });
          return true;
        }
      } catch {
        // Ignore non-matching or detached frames
      }
    }
  }
  return false;
}
