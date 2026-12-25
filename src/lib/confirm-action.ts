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
