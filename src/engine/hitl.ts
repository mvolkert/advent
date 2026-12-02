import { stdin as input, stdout as output } from 'node:process';
import { createInterface } from 'node:readline/promises';

export type HitlAction = 'done' | 'skip' | 'refill' | 'bonus' | 'quit';

/**
 * Prompts the human operator in the terminal to inspect the page,
 * click today's door if needed, solve any CAPTCHA, and submit.
 */
export async function promptHuman(message: string): Promise<HitlAction> {
  const rl = createInterface({ input, output });
  try {
    console.log(`\n[HITL] ${message}`);
    const raw = await rl.question(
      '  Aktion: [ENTER] erledigt/weiter | [r] Formular nochmal | [b] Bonus-Klicks (RafflePress) | [s] überspringen | [q] abbrechen > ',
    );
    const cmd = raw.trim().toLowerCase();
    if (cmd === 'r') return 'refill';
    if (cmd === 'b') return 'bonus';
    if (cmd === 's') return 'skip';
    if (cmd === 'q') return 'quit';
    return 'done';
  } finally {
    rl.close();
  }
}
