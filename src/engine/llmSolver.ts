import type { Frame, Page } from 'playwright';
import type { LlmAnswer, QuizOption, QuizQuestion } from '../types.js';

/**
 * Extracts and validates an LlmAnswer JSON object from raw model output
 * (handles optional markdown code fences).
 */
export function parseLlmJson(rawText: string): LlmAnswer {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned) as Partial<LlmAnswer>;
  if (typeof parsed.answer !== 'string' || typeof parsed.confidence !== 'number') {
    throw new Error('Ungültiges LLM-Antwortformat');
  }
  return {
    answer: parsed.answer,
    optionIndex: typeof parsed.optionIndex === 'number' ? parsed.optionIndex : null,
    confidence: parsed.confidence,
    reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : '',
  };
}

async function extractQuizFromScope(scope: Page | Frame): Promise<QuizQuestion | null> {
  try {
    const data = await scope.evaluate(() => {
      const IGNORE_Q = /wie kann ich ihnen helfen|wie werde ich über meinen gewinn informiert/i;
      const radios = Array.from(document.querySelectorAll('input[type="radio"]'));
      const options: Array<{ index: number; label: string }> = [];
      radios.forEach((radio, index) => {
        const r = radio as HTMLInputElement;
        let label = '';
        if (r.labels && r.labels.length > 0) {
          label = r.labels[0].innerText?.trim() ?? '';
        } else if (r.id) {
          const lbl = document.querySelector(`label[for="${CSS.escape(r.id)}"]`);
          if (lbl) label = (lbl as HTMLElement).innerText?.trim() ?? '';
        }
        if (!label) {
          label = r.closest('label')?.innerText?.trim() ?? r.value ?? '';
        }
        if (label) {
          options.push({ index, label });
        }
      });

      const hasTextInput = Boolean(
        document.querySelector(
          'input[name*="antwort" i], input[name*="loesung" i], input[name*="lösung" i], input[placeholder*="antwort" i], input[placeholder*="lösung" i]',
        ),
      );

      if (options.length === 0 && !hasTextInput) return null;

      // Prefer a question element near the radio buttons
      let question: string | null = null;
      if (radios.length > 0) {
        let cur: HTMLElement | null = radios[0].parentElement;
        for (let depth = 0; depth < 6 && cur && !question; depth++) {
          const localCandidates = Array.from(
            cur.querySelectorAll('legend, h1, h2, h3, h4, p, span, div, label'),
          )
            .map((el) => (el as HTMLElement).innerText?.trim() ?? '')
            .filter(
              (txt) =>
                txt.includes('?') &&
                txt.length >= 12 &&
                txt.length <= 300 &&
                !IGNORE_Q.test(txt),
            );
          if (localCandidates.length > 0) {
            // Pick the shortest specific question containing '?'
            localCandidates.sort((a, b) => a.length - b.length);
            question = localCandidates[0];
          }
          cur = cur.parentElement;
        }
      }

      if (!question) {
        const docCandidates = Array.from(
          document.querySelectorAll('legend, h1, h2, h3, h4, p, label, .question, [class*="question"]'),
        )
          .map((el) => (el as HTMLElement).innerText?.trim() ?? '')
          .filter(
            (txt) =>
              txt.includes('?') &&
              txt.length >= 12 &&
              txt.length <= 400 &&
              !IGNORE_Q.test(txt),
          );
        if (docCandidates.length > 0) {
          question = docCandidates[0];
        }
      }

      if (!question) return null;
      return { question, options, hasTextInput };
    });

    if (!data) return null;
    const frameUrl = 'url' in scope ? scope.url() : '';
    return {
      question: data.question,
      options: data.options.map((o): QuizOption => ({ ...o, frameUrl })),
      hasTextInput: data.hasTextInput,
      frameUrl,
    };
  } catch {
    return null;
  }
}

/**
 * Looks for a visible quiz question (with radio options or an answer input)
 * on the main page and all accessible iframes.
 */
export async function extractQuizFromPage(page: Page): Promise<QuizQuestion | null> {
  const main = await extractQuizFromScope(page);
  if (main) return main;
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    const sub = await extractQuizFromScope(frame);
    if (sub) return sub;
  }
  return null;
}

/**
 * Calls Gemini or an OpenAI-compatible API (via native fetch) to answer a quiz question.
 * Returns null if no API key / endpoint is configured.
 */
export async function solveQuizWithLlm(
  quiz: QuizQuestion,
  env: NodeJS.ProcessEnv = process.env,
): Promise<LlmAnswer | null> {
  const optionsText =
    quiz.options.length > 0
      ? quiz.options.map((o) => `[${o.index}] ${o.label}`).join('\n')
      : '(Freitextfeld – keine Multiple-Choice-Optionen)';

  const prompt = [
    'Du beantwortest eine kurze Gewinnspiel-Quizfrage auf Deutsch.',
    'Antworte ausschließlich mit einem gültigen JSON-Objekt im Format:',
    '{"answer": string, "optionIndex": number | null, "confidence": number, "reasoning": string}',
    '- confidence liegt zwischen 0.0 und 1.0.',
    '- Wenn Optionen gegeben sind, gib optionIndex als 0-basierten Index aus der Liste an.',
    '',
    `Frage: ${quiz.question}`,
    `Optionen:\n${optionsText}`,
  ].join('\n');

  if (env.GEMINI_API_KEY) {
    const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini API Fehler: HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Leere Antwort von Gemini API');
    return parseLlmJson(text);
  }

  if (env.OPENAI_API_KEY || env.LLM_BASE_URL) {
    const baseUrl = (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = env.OPENAI_MODEL || 'gpt-4o-mini';
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (env.OPENAI_API_KEY) {
      headers.Authorization = `Bearer ${env.OPENAI_API_KEY}`;
    }
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) {
      throw new Error(`LLM API Fehler: HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content;
    if (!text) throw new Error('Leere Antwort von OpenAI-kompatibler API');
    return parseLlmJson(text);
  }

  return null;
}

/**
 * Applies the LLM's answer to the matching radio button or text input when confidence >= 0.7.
 */
export async function applyQuizAnswer(
  page: Page,
  quiz: QuizQuestion,
  answer: LlmAnswer,
): Promise<boolean> {
  if (answer.confidence < 0.7) {
    return false;
  }

  const targetFrame =
    page.frames().find((f) => f.url() === quiz.frameUrl) ?? page.mainFrame();

  if (answer.optionIndex !== null && quiz.options.some((o) => o.index === answer.optionIndex)) {
    const radio = targetFrame.locator('input[type="radio"]').nth(answer.optionIndex);
    await radio.check({ force: true });
    return true;
  }

  if (quiz.hasTextInput) {
    const input = targetFrame
      .locator(
        'input[name*="antwort" i], input[name*="loesung" i], input[name*="lösung" i], input[placeholder*="antwort" i], input[placeholder*="lösung" i]',
      )
      .first();
    if (await input.isVisible()) {
      await input.fill(answer.answer);
      return true;
    }
  }

  return false;
}
