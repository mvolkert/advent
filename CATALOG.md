# Adventskalender-Gewinnspiele 2026 – Kuratierter Katalog

Dieser Katalog fasst relevante Online-Adventskalender 2026 aus den Bereichen **Technik**, **Urlaub / Reisen**, **Essen / Genuss** und **Mix (Technik/Reisen/Bargeld)** zusammen.

> [!NOTE]
> **Hinweise zur Quellenabdeckung:**
> - **Ausgewertet:** `https://www.adventskalender-gewinnspiele.de/` (419 Einträge gescannt, bereinigt um reine Sport-/Stadiontickets, reine Social-Media-Gewinnspiele auf Instagram/Facebook, reine Werbe-Links sowie doppelte Sparkassen-Einträge).
> - **Blockiert:** `https://www.mein-adventskalender.de/online-adventskalender-gewinnspiele/` ist durch eine **Cloudflare-Challenge** geschützt und wurde daher gemäß Richtlinie nicht automatisiert ausgelesen oder umgangen.
> - **Sparkassen-Hinweis:** Rund 22 regionale Sparkassen verlinken auf denselben zentralen Sparkassen-Adventskalender-Pool (ca. 100.000 € Gesamtgewinnsumme) – hier ist repräsentativ ein Eintrag gelistet.

---

## 1. Einfaches Formular (ohne Account – beste Automatisierbarkeit)

Diese Kalender verlangen keinen dauerhaften Account und zeigten bei der Analyse keine aktiven CAPTCHA-Marker auf der Startseite. (Einige erfordern ggf. einen Klick auf das heutige Türchen, bevor das Formular sichtbar wird.)

| ID | Anbieter | Kategorie | Gewinne (Auswahl) | Besonderheit | URL |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `basic-tutorials` | Basic Tutorials | Technik | PC-Hardware, Peripherie, Haushaltshilfen | Türchen-Link -> RafflePress („Nutze deine E-Mail“ + „Besuche uns auf...“-Klicks) | https://basic-tutorials.de/tag/adventskalender-2026/ |
| `allround-pc` | Allround-PC | Technik | PC-Hardware, Smartphones, Gadgets | Türchen-Kachel (`li.apc-door`) + Formular | https://www.allround-pc.com/aktionen/xxl-adventskalender-2026 |
| `computerbild` | ComputerBILD | Technik | Smart-Home-Technik (u.a. tink) | Türchen-Link -> Artikel-Formular | https://www.computerbild.de/adventskalender/ |
| `teltarif` | teltarif.de | Technik | Smartphones, Technik-Gadgets | Quizfrage + Formular direkt auf der Seite | https://www.teltarif.de/adventskalender/index.html |
| `dallmayr` | Dallmayr | Essen, Technik | Kaffee- & Genusspakete, Kaffeemaschinen | Direktformular (7 Türchen ab 1. Advent) | https://www.dallmayr.com/de/adventskalender/ |
| `aldi-nord` | ALDI NORD | Essen, Mix | Tagespreise & Einkaufsgutscheine | „Jetzt Türchen öffnen“-CTA | https://www.aldiventskalender.de/nord |
| `aldi-sued` | ALDI SÜD | Essen, Mix | Tagespreise & Einkaufsgutscheine | „Jetzt Türchen öffnen“-CTA | https://www.aldiventskalender.de/sued |
| `essen-und-trinken` | essen & trinken | Essen, Technik, Urlaub | Küchengeräte, Reisen, Technik | `fsd-games` iFrame | https://www.essen-und-trinken.de/adventskalender |
| `hoerzu` | HÖRZU (Funke) | Technik, Essen, Mix | Nikon, Samsung, Sonos, Tchibo, Kia | Türchen-Link -> Detailseite -> „JETZT GEWINNEN“ | https://www.funke.fun/gewinnspiele/hoerzu/adventskalender |
| `faz-selection` | F.A.Z. Selection | Urlaub, Mix | 10.000 € Reisegutschein & Sachpreise | „Heutiges Türchen öffnen“ -> E-Mail-Formular | https://selection.faz.net/adventskalender/ |
| `arosa-hotels` | A-ROSA Hotels | Urlaub | Wellness- & Resort-Aufenthalte | Türchen-Kachel -> Quizfrage + Formular (mit Honeypot) | https://arosahotels.de/gewinnspiele/adventskalender.html |
| `sparkasse-koeln` | Sparkasse (Pool) | Technik, Urlaub | Smartphones, TVs, PS5, Reisen (100.000 € Pool) | Repräsentativ für ~22 Sparkassen | https://www.ksk-koeln.de/de/home/aktionen/sparkassen-adventskalender.html |

---

## 2. Formular + CAPTCHA / Anti-Bot (Human-in-the-Loop nötig)

Die Playwright-Suite füllt hier alle Formularfelder (und beantwortet ggf. Quizfragen per LLM) vor, pausiert aber automatisch für **Human-in-the-Loop (HITL)**, sobald ein CAPTCHA erkannt wird.

| ID | Anbieter | Kategorie | Gewinne (Auswahl) | Schutz / Blocker | URL |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `inside-digital` | inside-digital.de | Technik | Smartphones (z.B. Xiaomi), Technik | `reCAPTCHA` | https://www.inside-digital.de/adventskalender |
| `t3n` | t3n | Technik | Tablets, Smartphones, Gadgets | `reCAPTCHA` | https://t3n.de/adventskalender/ |
| `t-online` | t-online | Urlaub, Mix | Malediven-Reise (10.000 €) & Tagespreise | `reCAPTCHA` | https://www.t-online.de/adventskalender/ |
| `varta-fuehrer` | Varta-Führer | Urlaub, Essen | Genusspakete, Restaurant- & Hotelgutscheine | `reCAPTCHA` + `Turnstile` | https://www.varta-guide.de/freizeit-guide/adventskalender-2026/ |
| `gamestar` | GameStar | Technik | Gaming-Hardware, PC-Zubehör | `Cloudflare Turnstile` | https://www.gamestar.de/kalender/xmas2026,18/ |
| `haribo` | Haribo | Essen | Nasch- & Fanpakete (nur E-Mail nötig) | `FriendlyCaptcha` | https://www.haribo.com/de-de/gewinnen/adventskalender |
| `teufel` | Lautsprecher Teufel | Technik | Lautsprecher & Audio-Hardware (Newsletter-Opt-in) | `reCAPTCHA` | https://www.teufel.de/adventskalender.html |
| `dr-oetker` | Dr. Oetker | Essen | Back- & Küchenpakete (Tagesfrage) | `Qualifio` | https://www.oetker.de/adventskalender |
| `aida` | AIDA Cruises | Urlaub | Kreuzfahrten & Reisegutscheine | Strenger Bot-Schutz (403) | https://aida.de/buchung/aktionen/adventskalender |
| `condor` | Condor | Urlaub | Flüge & Reisegutscheine (Quiz) | Strenger Bot-Schutz (403) | https://www.condor.com/de-de/entdecken/aktionen-specials/gewinnspiele/adventskalender/ |
| `holidaycheck` | HolidayCheck | Urlaub | Reisegutscheine | Strenger Bot-Schutz | https://www.holidaycheck.de/adventskalender |

---

## 3. Shared-Engine / Quiz-Kalender (LLM-Fragenbeantwortung hilfreich)

Diese Kalender nutzen häufig eine Gewinnspielfrage oder eine gemeinsame `_Calendar2`-iFrame-Engine. Mit gesetztem `GEMINI_API_KEY` (oder `OPENAI_API_KEY`) versucht die Suite erkannte Fragen automatisch zu beantworten.

| ID | Anbieter | Kategorie | Gewinne (Auswahl) | Besonderheit | URL |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `focus-online` | FOCUS Online | Mix, Urlaub | 10.000 € Cash & Tagespreise (33.000 €) | `_Calendar2` iFrame (WAF / HTTP 403 im Headless-Modus) | https://games.focus.de/adventskalender/ |
| `bild` | BILD | Technik, Mix | Teufel, Metz, Nintendo, Segway, 10.000 € Cash | `_Calendar2` iFrame | https://spiele.bild.de/adventskalender/ |
| `connect` | connect | Technik, Urlaub | Segway, Metz, EIZO, Nintendo, ECOVACS, Aldiana | `_Calendar2` iFrame (WAF / HTTP 403 im Headless-Modus) | https://spiele.connect.de/adventskalender/ |
| `friedr-dick` | Friedr. Dick | Essen | Hochwertige Küchenmesser & -zubehör | Tägliche Quizfrage | https://www.dick.de/messer/aktuelles/detail/f-dick-adventskalender-2026 |

---

## 4. Dauerhafter Account / App-Pflicht (standardmäßig deaktiviert)

Diese Gewinnspiele erfordern ein bestehendes Kundenkonto, eine App-Anmeldung oder Drittanbieter-Login (z.B. Gleam) und sind in der Suite standardmäßig deaktiviert (`--include-account` zum Einblenden).

| ID | Anbieter | Kategorie | Gewinne (Auswahl) | Anforderung | URL |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `netzwelt` | netzwelt | Technik | MediaMarkt/Saturn Technik-Preise | `Gleam.io` Login | https://www.netzwelt.de/adventskalender-2026.html |
| `aral` | ARAL | Technik | Nintendo Switch & Tagespreise | `mein.aral.de` Account | https://mein.aral.de/adventskalender/ |
| `kaufland` | Kaufland | Essen, Urlaub, Technik | Smartphones, Flugreise, Auto | Kaufland-Konto / App | https://filiale.kaufland.de/highlights/adventskalender.html |
| `tchibo` | Tchibo | Essen | Kaffee & Sachpreise | Konto / Newsletter-Abo | https://www.tchibo.de/ |
| `hardware-journal` | Hardware Journal | Technik | PC-Hardware & Peripherie | Foren-Account (Pflichtfeld Forennick) + Altcha | https://www.hardware-journal.de/adventskalender-2026 |
