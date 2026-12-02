import type { Frame, Page } from 'playwright';
import type { CaptchaDetection } from '../types.js';

interface CaptchaSignature {
  label: string;
  selector: string;
}

const CAPTCHA_SIGNATURES: CaptchaSignature[] = [
  {
    label: 'reCAPTCHA',
    selector: '.g-recaptcha, iframe[src*="google.com/recaptcha"], iframe[src*="recaptcha.net"]',
  },
  {
    label: 'hCaptcha',
    selector: '.h-captcha, iframe[src*="hcaptcha.com"]',
  },
  {
    label: 'Cloudflare Turnstile',
    selector: '.cf-turnstile, iframe[src*="challenges.cloudflare.com"]',
  },
  {
    label: 'FriendlyCaptcha',
    selector: '.frc-captcha',
  },
  {
    label: 'Altcha',
    selector: 'altcha-widget, input[id^="altcha_checkbox"], .altcha',
  },
];

async function scanScope(scope: Page | Frame, found: Set<string>): Promise<void> {
  for (const sig of CAPTCHA_SIGNATURES) {
    try {
      const count = await scope.locator(sig.selector).count();
      if (count > 0) {
        found.add(sig.label);
      }
    } catch {
      // Cross-origin or detached frame; ignore
    }
  }
}

/**
 * Strictly read-only detection of CAPTCHA widgets across main page and frames.
 * Never clicks, solves, or bypasses any CAPTCHA.
 */
export async function detectCaptcha(page: Page): Promise<CaptchaDetection> {
  const found = new Set<string>();
  await scanScope(page, found);
  for (const frame of page.frames()) {
    await scanScope(frame, found);
  }
  const types = [...found];
  return {
    detected: types.length > 0,
    types,
  };
}
