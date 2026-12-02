import { existsSync, readFileSync } from 'node:fs';
import type { Profile } from '../types.js';

/**
 * Loads and validates family profiles from JSON, filtering by `enabled`
 * and optional CLI profile IDs.
 */
export function loadProfiles(filePath: string, filterIds?: string[]): Profile[] {
  if (!existsSync(filePath)) {
    throw new Error(
      `Profildatei nicht gefunden: "${filePath}".\n` +
        `Bitte kopiere "profiles.example.json" nach "profiles.json" und trage eure echten Daten ein.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf-8'));
  } catch (err) {
    throw new Error(`Ungültiges JSON in "${filePath}": ${(err as Error).message}`);
  }

  if (!Array.isArray(parsed)) {
    throw new Error(`"${filePath}" muss ein JSON-Array von Profilen enthalten.`);
  }

  const profiles: Profile[] = [];
  for (const [idx, item] of parsed.entries()) {
    if (!item || typeof item !== 'object') {
      throw new Error(`Profil #${idx} in "${filePath}" ist kein Objekt.`);
    }
    const p = item as Partial<Profile>;
    if (!p.id || !p.firstName || !p.lastName || !p.email) {
      throw new Error(
        `Profil #${idx} (${p.id ?? 'unbekannt'}) fehlt mindestens ein Pflichtfeld: id, firstName, lastName, email.`,
      );
    }
    profiles.push({
      id: String(p.id),
      label: p.label ? String(p.label) : String(p.id),
      enabled: p.enabled ?? true,
      salutation: p.salutation ?? 'Herr',
      firstName: String(p.firstName),
      lastName: String(p.lastName),
      email: String(p.email),
      street: p.street ? String(p.street) : '',
      houseNumber: p.houseNumber ? String(p.houseNumber) : '',
      zip: p.zip ? String(p.zip) : '',
      city: p.city ? String(p.city) : '',
      birthDate: p.birthDate ? String(p.birthDate) : '',
      phone: p.phone ? String(p.phone) : undefined,
    });
  }

  if (filterIds && filterIds.length > 0) {
    const wanted = new Set(filterIds.map((id) => id.trim().toLowerCase()));
    const matched = profiles.filter((p) => wanted.has(p.id.toLowerCase()));
    if (matched.length === 0) {
      throw new Error(
        `Keines der angegebenen Profile (${filterIds.join(', ')}) wurde in "${filePath}" gefunden.`,
      );
    }
    return matched;
  }

  return profiles.filter((p) => p.enabled);
}
