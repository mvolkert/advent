# Adventskalender-Gewinnspiel-Suite 2026

Eine modulare **TypeScript + Playwright**-Suite, um ausgewählte Online-Adventskalender (Technik, Urlaub, Essen & Mix; ohne Sport-Tickets) automatisiert mit mehreren Familien-Profilen (`Ich`, `Mama`, `Papa`, `Geschwister`) durchzugehen.

- **Multi-Profil-Isolation & Persistente Browser-Profile (`--persistent`):** Jedes aktive Familien-Profil läuft in einem eigenen `BrowserContext`. Mit `--persistent` werden Cookies/Logins dauerhaft unter `data/browser-profiles/<id>/` gespeichert (hilfreich für Seiten mit Login wie Gleam.io, ARAL oder F.A.Z.).
- **Human-in-the-Loop (HITL):** CAPTCHAs (`reCAPTCHA`, `hCaptcha`, `Cloudflare Turnstile`, `FriendlyCaptcha`) werden **niemals** umgangen oder automatisch geklickt, sondern sauber erkannt und für euch pausiert.
- **Automatisches Türchen-Öffnen (`doorOpener`):** Erkennt und klickt das heutige Türchen (mit verifizierten Adaptern für u. a. Basic Tutorials, A-ROSA, F.A.Z. Selection, HÖRZU, inside-digital, Allround-PC, Hardware-Journal, ALDI, ComputerBILD sowie generischer Fallback-Heuristik).
- **RafflePress & „Besuche uns auf...“-Klicks:** Erkennt RafflePress-Widgets (z. B. bei Basic Tutorials), klickt auf „Nutze deine E-Mail“, füllt Name/E-Mail ein und klickt automatisch sichere „Besuche uns auf Facebook/Instagram/YouTube“- bzw. „Folge uns auf...“-Bonusaktionen (schließt geöffnete Social-Tabs sofort wieder und überspringt Umfragen/Bezahl-Aktionen). Mit `--no-bonus` deaktivierbar, im HITL-Menü mit `b` manuell nachholbar.
- **Sauberes Formular-Scoping:** Suchfelder, Blog-Kommentarfelder, Footer-Newsletterboxen und Honeypot-Felder werden automatisch ignoriert.
- **Türchen-Workflow (`[r]` / `[b]`):** Falls erst das heutige Türchen manuell angeklickt werden muss, klickt ihr es im Browser und drückt im Terminal `r` (Formular ausfüllen) oder `b` (RafflePress-Bonus-Klicks ausführen).
- **Optionale LLM-Quiz-Unterstützung:** Mit einem `GEMINI_API_KEY` oder `OPENAI_API_KEY` (auch lokales Ollama über `LLM_BASE_URL`) werden erkannte Gewinnspielfragen vorab beantwortet.
- **Tages-Historie:** Bereits erledigte Kalender pro Profil und Tag werden in `data/history.json` gespeichert und beim nächsten Lauf übersprungen.

---

## Einrichtung

1. **Abhängigkeiten & Browser installieren** (falls noch nicht geschehen):
   ```powershell
   npm install
   npx playwright install chromium
   ```

2. **Familien-Profile anlegen:**
   ```powershell
   Copy-Item profiles.example.json profiles.json
   ```
   Tragt in `profiles.json` eure echten Namen, E-Mail-Adressen und Anschriften ein (`profiles.json` ist in `.gitignore` und wird nicht eingecheckt).

3. **Standard-Optionen in `.env` festlegen (kein langer CLI-Aufruf nötig):**
   ```powershell
   Copy-Item .env.example .env
   ```
   In `.env` kannst du einmalig `ADVENT_AUTO_SUBMIT=true`, `ADVENT_PERSISTENT=true`, `ADVENT_INCLUDE_CAPTCHA=true`, `ADVENT_CATEGORIES=...` usw. setzen – danach reicht einfach `npm run advent`. (CLI-Flags überschreiben die `.env`-Werte jederzeit.)

4. **Quizfragen ohne API-Key über Antigravity (Tages-Cache) ODER per API-Key:**
   - **Ohne API-Key (empfohlen):**
     1. `npm run scan-quiz` ausführen → sammelt alle Tagesfragen in `data/quiz-questions.json`.
     2. Im Chat zu Antigravity sagen: *„Beantworte die Fragen in `data/quiz-questions.json`“* → schreibt die Antworten in `data/quiz-answers.json`.
     3. `npm run advent` nutzt die Antworten automatisch für alle Familien-Profile.
   - **Optional mit API-Key:** `.env.example` nach `.env` kopieren und `GEMINI_API_KEY` oder `OPENAI_API_KEY` hinterlegen.

---

## Nutzung

```powershell
# Alle kuratierten Kalender anzeigen
npm run list

# Standard-Lauf (einfache Formulare + Quiz-Kalender, für alle aktiven Profile)
npm run advent

# Nur Technik- & Urlaub-Kalender, inklusive CAPTCHA-Kalender (HITL)
npm run advent -- --category technik,urlaub --include-captcha

# Nur für bestimmte Profile starten
npm run advent -- --profiles ich,mama

# Trockenlauf ohne HITL-Pause und ohne History-Eintrag
npm run advent -- --dry-run --calendar basic-tutorials

# Bestimmten Tag testen & Bonus-Klicks deaktivieren
npm run advent -- --day 2 --no-bonus

# Mit persistenten Browser-Profilen (Logins bleiben erhalten) inkl. Account-Kalendern
npm run advent -- --persistent --include-account --include-captcha

# Automatisch absenden, sobald kein CAPTCHA im Weg ist (HITL nur bei CAPTCHA/Quiz-Rückfrage)
npm run advent -- --auto-submit --include-captcha
```

---

## Wichtiger Hinweis zu Teilnahmebedingungen

Viele Adventskalender erlauben laut Teilnahmebedingungen nur **eine Teilnahme pro Person/Haushalt** oder setzen das **Mindestalter 18 Jahre** voraus. Prüft im Zweifel die Teilnahmebedingungen, insbesondere wenn mehrere Profile im selben Haushalt wohnen. Die Suite füllt Formulare aus und lässt euch den finalen Klick / das Absenden kontrollieren.
