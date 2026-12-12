// Runs before every test file (setupFiles in vite.config.ts).
//
// A test fails on a console warning or error it did not say it expects. Such
// a line is something that went wrong where nobody looks: a read that failed
// against a fake that does not answer as AgentBus does, or a React update
// outside act(). A run full of them hides the next one that matters.
//
// A test that makes one on purpose (a stream it breaks, a read it refuses)
// says so with expectConsole('warn', /pattern/). An expected line is not
// printed; any other is printed and fails its test.
//
// console is wrapped directly, not with vi.spyOn, so that a test's
// vi.restoreAllMocks() cannot take the guard away.
import { afterAll, afterEach, beforeEach } from 'vitest';

type Level = 'warn' | 'error';

interface Guard {
  expected: { level: Level; pattern: RegExp }[];
  unexpected: string[];
}

// One guard per test file's context, shared by this file and the tests
// whatever module instance each of them gets.
const KEY = Symbol.for('agentbus-cockpit.consoleGuard');
const store = globalThis as unknown as Record<symbol, Guard | undefined>;
const guard: Guard = (store[KEY] ??= { expected: [], unexpected: [] });

// expectConsole lets the running test write a line at level that matches
// pattern. It holds until that test ends.
export function expectConsole(level: Level, pattern: RegExp): void {
  guard.expected.push({ level, pattern });
}

// One argument as console shows it: an error by its name and message.
function shown(a: unknown): string {
  if (a instanceof Error) return `${a.name}: ${a.message}`;
  if (typeof a === 'string') return a;
  try {
    return JSON.stringify(a) ?? String(a);
  } catch {
    return String(a);
  }
}

for (const level of ['warn', 'error'] as const) {
  const original = console[level].bind(console);
  console[level] = (...args: unknown[]) => {
    const text = args.map(shown).join(' ');
    if (guard.expected.some((e) => e.level === level && e.pattern.test(text))) return;
    guard.unexpected.push(`console.${level}: ${text}`);
    original(...args);
  };
}

function fail(when: string): void {
  if (guard.unexpected.length === 0) return;
  const lines = guard.unexpected.splice(0);
  throw new Error(
    `${lines.length} unexpected console line(s) ${when}. Fix the cause, or say the test expects it with expectConsole():\n` +
      lines.map((l) => `  ${l.split('\n')[0]}`).join('\n'),
  );
}

beforeEach(() => {
  guard.expected.length = 0;
  guard.unexpected.length = 0;
});

// Hooks run last-registered first, so this check runs after the test file's
// own afterEach (an unmount can log too).
afterEach(() => {
  fail('during this test');
  guard.expected.length = 0;
});

// A line logged once every test has ended, by work a test left running.
afterAll(() => fail('after the last test of this file'));
