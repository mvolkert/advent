import type { Frame, Locator, Page } from 'playwright';
import type { FormFillResult, Profile } from '../types.js';

type FieldKind =
  | 'salutation'
  | 'firstName'
  | 'lastName'
  | 'fullName'
  | 'email'
  | 'street'
  | 'houseNumber'
  | 'zip'
  | 'city'
  | 'phone'
  | 'birthDate';

interface FieldDescriptor {
  kind: FieldKind | null;
  labelText: string;
}

const REQUIRED_CHECKBOX_RE =
  /(teilnahmebedingungen|datenschutz|agb|18\s*jahre|volljährig|einverstanden|datenschutzerklärung|gewinnspielbedingungen|\brules\b|\bregeln\b)/i;
const MARKETING_CHECKBOX_RE =
  /(newsletter|werbung|marketing|partnerangebote|werbliche|aktionen\s+per\s+e-mail)/i;

function classifyField(hint: string, inputType: string): FieldKind | null {
  const h = hint.toLowerCase();
  if (inputType === 'email') return 'email';
  if (inputType === 'tel') return 'phone';
  if (/\b(e-?mail|mail)\b/.test(h)) return 'email';
  if (/\b(anrede|salutation|geschlecht|title)\b/.test(h)) return 'salutation';
  if (/\b(vorname|first[_\s-]?name|given[_\s-]?name)\b/.test(h)) return 'firstName';
  if (/\b(nachname|familienname|last[_\s-]?name|family[_\s-]?name|surname)\b/.test(h))
    return 'lastName';
  if (/\b(straße|strasse|street|anschrift|adresse|address)\b/.test(h)) return 'street';
  if (/\b(hausnummer|hausnr|hnr|house[_\s-]?number)\b/.test(h)) return 'houseNumber';
  if (/\b(plz|postleitzahl|zip|postal[_\s-]?code)\b/.test(h)) return 'zip';
  if (/\b(ort|stadt|wohnort|city|town)\b/.test(h)) return 'city';
  if (/\b(telefon|phone|tel|mobil|handy)\b/.test(h)) return 'phone';
  if (/\b(geburt|birth|dob)\b/.test(h)) return 'birthDate';
  if (/\b(fullname|vor-?\s*und\s*(?:nach|zu)name|vollständiger\s+name|name)\b/.test(h) && !/benutzer|user/.test(h))
    return 'fullName';
  return null;
}

async function getFieldHint(scope: Page | Frame, el: Locator): Promise<string> {
  try {
    return await el.evaluate((node) => {
      const htmlEl = node as HTMLElement & {
        name?: string;
        id?: string;
        placeholder?: string;
        autocomplete?: string;
        labels?: NodeListOf<HTMLLabelElement>;
      };
      const parts: string[] = [
        htmlEl.getAttribute('name') ?? '',
        htmlEl.getAttribute('id') ?? '',
        htmlEl.getAttribute('placeholder') ?? '',
        htmlEl.getAttribute('autocomplete') ?? '',
        htmlEl.getAttribute('aria-label') ?? '',
      ];
      if (htmlEl.labels && htmlEl.labels.length > 0) {
        for (const lbl of htmlEl.labels) {
          parts.push(lbl.innerText ?? '');
        }
      } else if (htmlEl.id) {
        const lbl = document.querySelector(`label[for="${CSS.escape(htmlEl.id)}"]`);
        if (lbl) parts.push((lbl as HTMLElement).innerText ?? '');
      }
      const parentLabel = htmlEl.closest('label');
      if (parentLabel) {
        parts.push((parentLabel as HTMLElement).innerText ?? '');
      }
      return parts.join(' ').replace(/\s+/g, ' ').trim();
    });
  } catch {
    return '';
  }
}

async function selectSalutation(el: Locator, salutation: Profile['salutation']): Promise<boolean> {
  const candidates =
    salutation === 'Frau'
      ? ['frau', 'ms', 'mrs', 'female', 'weiblich', 'f']
      : salutation === 'Herr'
        ? ['herr', 'mr', 'male', 'männlich', 'm']
        : ['divers', 'diverse', 'other', 'keine angabe', 'd'];

  const options = await el.locator('option').all();
  for (const opt of options) {
    const val = ((await opt.getAttribute('value')) ?? '').trim().toLowerCase();
    const txt = ((await opt.innerText()) ?? '').trim().toLowerCase();
    if (candidates.some((c) => txt === c || val === c || txt.startsWith(c))) {
      const rawVal = await opt.getAttribute('value');
      if (rawVal !== null) {
        await el.selectOption(rawVal);
        return true;
      }
    }
  }
  return false;
}

async function shouldSkipControl(el: Locator, type: string): Promise<boolean> {
  if (['hidden', 'submit', 'button', 'reset', 'image', 'file', 'search', 'range'].includes(type)) {
    return true;
  }
  return await el.evaluate((node) => {
    const htmlEl = node as HTMLElement & { name?: string; id?: string };
    const name = (htmlEl.getAttribute('name') ?? '').toLowerCase();
    const id = (htmlEl.getAttribute('id') ?? '').toLowerCase();

    // Skip search inputs
    if (name === 's' || name === 'q' || id.includes('search') || name.includes('search')) {
      return true;
    }
    // Skip CAPTCHA / anti-bot widgets so they are never clicked automatically
    const cls = (htmlEl.getAttribute('class') ?? '').toLowerCase();
    if (
      /altcha|captcha|turnstile/.test(id) ||
      /altcha|captcha|turnstile/.test(name) ||
      /altcha|captcha|turnstile/.test(cls) ||
      Boolean(htmlEl.closest('altcha-widget, .altcha, .g-recaptcha, .h-captcha, .cf-turnstile, .frc-captcha'))
    ) {
      return true;
    }
    // Skip honeypots / hidden aria fields
    if (
      name === 'website' ||
      name.includes('honeypot') ||
      htmlEl.getAttribute('aria-hidden') === 'true'
    ) {
      return true;
    }
    // Skip WordPress comment forms
    if (
      id === 'comment' ||
      name === 'author' ||
      name === 'url' ||
      Boolean(htmlEl.closest('form#commentform, .comment-respond, #respond'))
    ) {
      return true;
    }
    // Skip footer/unrelated newsletter boxes
    if (
      Boolean(htmlEl.closest('footer')) ||
      id.includes('footer') ||
      name.includes('mailpoet') ||
      id.includes('mailpoet')
    ) {
      return true;
    }
    return false;
  });
}

async function fillScope(
  scope: Page | Frame,
  profile: Profile,
  result: FormFillResult,
  scopeSelector?: string,
): Promise<void> {
  const root = scopeSelector ? scope.locator(scopeSelector).first() : scope;
  let inputs: Locator[] = [];
  if (scopeSelector) {
    const count = await (root as Locator).count().catch(() => 0);
    if (count === 0) return;
    // If scopeSelector points directly to an input/select/textarea, include it
    const tagSelf = await (root as Locator).evaluate((n) => n.tagName.toLowerCase()).catch(() => '');
    if (['input', 'select', 'textarea'].includes(tagSelf)) {
      inputs = [root as Locator];
    } else {
      inputs = await (root as Locator).locator('input, select, textarea').all();
    }
  } else {
    inputs = await scope.locator('input, select, textarea').all();
  }

  const classified: Array<{ el: Locator; tag: string; type: string; desc: FieldDescriptor }> = [];
  let hasSeparateHouseNumber = false;

  for (const el of inputs) {
    try {
      if (!(await el.isVisible())) continue;
      if (await el.isDisabled()) continue;
      const tag = await el.evaluate((n) => n.tagName.toLowerCase());
      const type = ((await el.getAttribute('type')) ?? 'text').toLowerCase();
      if (await shouldSkipControl(el, type)) continue;

      const hint = await getFieldHint(scope, el);
      if (type === 'checkbox') {
        if (REQUIRED_CHECKBOX_RE.test(hint) && !MARKETING_CHECKBOX_RE.test(hint)) {
          if (!(await el.isChecked())) {
            await el.check({ force: true });
          }
          result.checkedBoxes.push(hint.slice(0, 60));
        }
        continue;
      }
      if (type === 'radio') continue;

      const kind = classifyField(hint, type);
      if (kind === 'houseNumber') hasSeparateHouseNumber = true;
      classified.push({ el, tag, type, desc: { kind, labelText: hint } });
    } catch {
      // Ignore detached elements
    }
  }

  for (const item of classified) {
    const { el, tag, desc } = item;
    if (!desc.kind) {
      if (desc.labelText) result.skippedFields.push(desc.labelText.slice(0, 40));
      continue;
    }

    try {
      if (tag === 'select' && desc.kind === 'salutation') {
        if (await selectSalutation(el, profile.salutation)) {
          result.filledFields.push('salutation');
        }
        continue;
      }

      const valueMap: Record<Exclude<FieldKind, 'salutation'>, string> = {
        firstName: profile.firstName,
        lastName: profile.lastName,
        fullName: `${profile.firstName} ${profile.lastName}`.trim(),
        email: profile.email,
        street: hasSeparateHouseNumber
          ? profile.street
          : `${profile.street} ${profile.houseNumber}`.trim(),
        houseNumber: profile.houseNumber,
        zip: profile.zip,
        city: profile.city,
        phone: profile.phone ?? '',
        birthDate: profile.birthDate,
      };

      const value = desc.kind === 'salutation' ? profile.salutation : valueMap[desc.kind];
      if (!value) continue;

      if (tag === 'input' || tag === 'textarea') {
        await el.fill(value);
        result.filledFields.push(desc.kind);
      }
    } catch {
      // Skip non-fillable controls
    }
  }
}

/**
 * Scans the page and all accessible iframes for German sweepstakes form fields
 * and fills them with the given profile. Never checks newsletter/marketing boxes
 * and skips search, comment, footer-newsletter, and honeypot fields.
 */
export async function fillForms(
  page: Page,
  profile: Profile,
  options?: { scopeSelector?: string },
): Promise<FormFillResult> {
  const result: FormFillResult = {
    filledFields: [],
    checkedBoxes: [],
    skippedFields: [],
  };

  await fillScope(page, profile, result, options?.scopeSelector);
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    await fillScope(frame, profile, result, options?.scopeSelector);
  }

  return result;
}

const SUBMIT_TEXT_RE =
  /^(absenden|abschicken|jetzt\s+teilnehmen|teilnehmen|jetzt\s+gewinnen|senden|mitmachen|submit)$/i;

async function findAndClickSubmitInScope(
  scope: Page | Frame,
  scopeSelector?: string,
): Promise<{ clicked: boolean; label?: string }> {
  const root = scopeSelector ? scope.locator(scopeSelector).first() : scope;
  if (scopeSelector) {
    const count = await (root as Locator).count().catch(() => 0);
    if (count === 0) return { clicked: false };
  }

  const candidates = await root
    .locator('button[type="submit"], input[type="submit"], button, a[role="button"], a.cta-button')
    .all();

  for (const el of candidates) {
    try {
      if (!(await el.isVisible())) continue;
      if (await el.isDisabled()) continue;

      const meta = await el.evaluate((node) => {
        const h = node as HTMLElement & { type?: string; value?: string; id?: string; name?: string };
        const id = (h.getAttribute('id') ?? '').toLowerCase();
        const name = (h.getAttribute('name') ?? '').toLowerCase();
        const type = (h.getAttribute('type') ?? '').toLowerCase();
        const inExcluded = Boolean(
          h.closest('footer, form#commentform, .comment-respond, #respond, header, nav'),
        );
        const text = (h.innerText || h.getAttribute('value') || '').replace(/\s+/g, ' ').trim();
        return { id, name, type, inExcluded, text };
      });

      if (meta.inExcluded) continue;
      if (
        meta.id.includes('search') ||
        meta.id.includes('footer') ||
        meta.id.includes('newsletter') ||
        meta.name.includes('search')
      ) {
        continue;
      }

      if (meta.type === 'submit' || SUBMIT_TEXT_RE.test(meta.text)) {
        await el.click({ force: true, timeout: 2000 });
        return { clicked: true, label: meta.text || 'Submit' };
      }
    } catch {
      // Ignore detached controls
    }
  }
  return { clicked: false };
}

/**
 * Clicks the primary sweepstakes submit button (excluding search, comment, header, and footer buttons).
 */
export async function clickSubmitButton(
  page: Page,
  options?: { scopeSelector?: string },
): Promise<{ clicked: boolean; label?: string }> {
  const mainRes = await findAndClickSubmitInScope(page, options?.scopeSelector);
  if (mainRes.clicked) {
    await page.waitForTimeout(1800);
    return mainRes;
  }

  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    const subRes = await findAndClickSubmitInScope(frame, options?.scopeSelector);
    if (subRes.clicked) {
      await page.waitForTimeout(1800);
      return subRes;
    }
  }
  return { clicked: false };
}
