import { afterEach, expect, test } from 'bun:test';
import { Glob } from 'bun';
import { confirmAction, createApprovalGate } from '@/lib/confirm-action';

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

test('links from one site that arrive together need one answer, others wait for their turn', async () => {
  const asked: string[] = [];
  const answers: Array<(yes: boolean) => void> = [];
  let time = 1000;
  const approve = createApprovalGate(
    (message) => {
      asked.push(message);
      return new Promise((resolve) => answers.push(resolve));
    },
    () => time,
  );
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  const results = [approve('a', 'a1'), approve('a', 'a2'), approve('b', 'b1')];
  await settle();
  expect(asked).toEqual(['a1']);

  time += 60_000; // a slow answer still counts from the moment it is given
  answers[0](true);
  await settle();
  expect(asked).toEqual(['a1', 'b1']);
  answers[1](false);
  expect(await Promise.all(results)).toEqual([true, true, false]);

  time += 30_000;
  const later = approve('a', 'a3');
  await settle();
  expect(asked).toEqual(['a1', 'b1', 'a3']);
  answers[2](false);
  expect(await later).toBe(false);

  const afterRefusal = approve('a', 'a4'); // a refusal is not remembered as an approval
  await settle();
  expect(asked).toEqual(['a1', 'b1', 'a3', 'a4']);
  answers[3](true);
  expect(await afterRefusal).toBe(true);
});

test('no code uses the browser prompts, which do not block inside Tauri', async () => {
  const found: string[] = [];
  for await (const file of new Glob('src/**/*.{ts,tsx}').scan('.')) {
    if (/confirm-action\.ts$/.test(file)) continue;
    const code = (await Bun.file(file).text()).replace(/\/\*[\s\S]*?\*\//g, '');
    if (
      /(window|globalThis)\??\.(confirm|alert|prompt)\(|(?<![.\w])(confirm|alert|prompt)\(/.test(
        code,
      )
    ) {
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
