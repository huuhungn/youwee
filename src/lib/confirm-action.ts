import { confirm } from '@tauri-apps/plugin-dialog';

/**
 * Ask before an action. Use this instead of window.confirm: the dialog plugin replaces that one with an async
 * function, so `if (!window.confirm(...))` never stops anything. A dialog that cannot be shown counts as "no".
 */
export async function confirmAction(message: string): Promise<boolean> {
  try {
    return await confirm(message, { kind: 'warning' });
  } catch (error) {
    console.error('Failed to show the confirmation dialog:', error);
    return false;
  }
}

const APPROVAL_MS = 30_000;

/**
 * Ask one question at a time and remember a "yes" for 30 seconds per key, so several links from one site
 * that arrive while the first prompt is open need one answer, not a pile of dialogs.
 */
export function createApprovalGate(ask = confirmAction, now = Date.now) {
  const approvedUntil = new Map<string, number>();
  let lastTurn: Promise<unknown> = Promise.resolve();

  return (key: string, message: string): Promise<boolean> => {
    const turn = lastTurn.then(async () => {
      if ((approvedUntil.get(key) ?? 0) > now()) return true;
      const approved = await ask(message);
      if (approved) approvedUntil.set(key, now() + APPROVAL_MS);
      return approved;
    });
    lastTurn = turn.catch(() => {});
    return turn;
  };
}
