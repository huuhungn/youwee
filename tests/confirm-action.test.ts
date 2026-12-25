import { afterEach, expect, test } from 'bun:test';
import { Glob } from 'bun';
import { confirmAction } from '@/lib/confirm-action';

const root = globalThis as { window?: unknown };
const originalWindow = root.window;

function answerDialogWith(invoke: (command: string) => Promise<unknown>) {
  root.window = { __TAURI_INTERNALS__: { invoke } };
}

afterEach(() => {
  if (originalWindow === undefined) {
    delete root.window;
  } else {
    root.window = originalWindow;
  }
});

test('only an accepted dialog confirms the action', async () => {
  answerDialogWith(async () => 'Ok');
  expect(await confirmAction('Delete?')).toBe(true);

  answerDialogWith(async () => 'Cancel');
  expect(await confirmAction('Delete?')).toBe(false);
});

test('a dialog that cannot be shown counts as no', async () => {
  answerDialogWith(() => Promise.reject(new Error('dialog.message not allowed')));
  expect(await confirmAction('Delete?')).toBe(false);
});

test('no code uses the browser prompts, which do not block inside Tauri', async () => {
  const found: string[] = [];
  for await (const file of new Glob('src/**/*.{ts,tsx}').scan('.')) {
    const code = (await Bun.file(file).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    if (/window\.(confirm|alert|prompt)\(|(?<![.\w])(confirm|alert)\((?!message, \{)/.test(code)) {
      found.push(file);
    }
  }
  expect(found).toEqual([]);
});

test('every use of confirmAction waits for the answer', async () => {
  const found: string[] = [];
  for await (const file of new Glob('src/**/*.{ts,tsx}').scan('.')) {
    const code = await Bun.file(file).text();
    if (/(?<!await |function )confirmAction\(/.test(code)) {
      found.push(file);
    }
  }
  expect(found).toEqual([]);
});
