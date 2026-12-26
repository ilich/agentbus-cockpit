// @vitest-environment jsdom
import { act, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { Guard } from '../components/Guard';
import { DataSource, SessionSummary } from '../types';
import { click, ev, flush, liveReplay, render, rowSession, shownSession } from './helpers';

afterEach(() => vi.restoreAllMocks());

// React logs every error a boundary catches; each test says it expected them.
function quietErrors() {
  return vi.spyOn(console, 'error').mockImplementation(() => undefined);
}

// Two sessions; the newer one, opened first, comes from the service with a
// title that is not text.
function oneBadSession(): DataSource {
  const { source } = liveReplay([
    ev({ seq: 1, session: 'good', kind: 'session.registered', agent: 'claude', folder: '/w' }),
    ev({ seq: 2, session: 'good', kind: 'turn.started', turn: 'T0', exchange: 'x0', text: 'fine prompt' }),
    ev({ seq: 3, session: 'bad', kind: 'session.registered', agent: 'claude', folder: '/w' }),
    ev({ seq: 4, session: 'bad', kind: 'turn.started', turn: 'T1', exchange: 'x1', text: 'odd prompt' }),
  ]);
  delete source.subscribe;
  const read = source.getSessions;
  source.getSessions = async () =>
    (await read()).map((s): SessionSummary => (s.id === 'bad' ? { ...s, title: { text: 'odd' } as unknown as string } : s));
  return source;
}

describe('Guard', () => {
  it('one malformed session fails its own row and column, and the rest of the cockpit stays', async () => {
    const logged = quietErrors();
    const r = await render(<App dataSource={oneBadSession()} />);
    await flush();
    await flush();

    // The cockpit is drawn: both rows are listed, the bad one as its error.
    const rows = Array.from(r.container.querySelectorAll('#sessions .sess'));
    expect(rows.map(rowSession)).toEqual(['bad', 'good']);
    expect(rows[0].querySelector('.guard')?.textContent).toMatch(/^Could not show this: Objects are not valid as a React child/);
    expect(rows[1].querySelector('.guard')).toBeNull();
    expect(rows[1].textContent).toContain('fine prompt');

    // The bad session, opened first, fails the conversation column alone.
    expect(r.container.querySelector('#convo .guard')).not.toBeNull();
    expect(logged).toHaveBeenCalled();

    // Opening the other session draws the column again, with that session.
    await click(rows[1]);
    await flush();
    expect(shownSession(r.container)).toBe('good');
    expect(r.container.querySelector('#convo .guard')).toBeNull();
    expect(r.container.querySelector('#convo')?.textContent).toContain('fine prompt');
  });

  it('draws its part again on Try again, and when resetKey changes', async () => {
    quietErrors();
    let broken = true;
    const Part = () => {
      if (broken) throw new Error('bad record');
      return <p className="part">drawn</p>;
    };
    let setKey: (k: number) => void = () => undefined;
    const Host = () => {
      const [key, set] = useState(0);
      setKey = set;
      return (
        <Guard resetKey={key}>
          <Part />
        </Guard>
      );
    };
    const r = await render(<Host />);
    expect(r.container.textContent).toBe('Could not show this: bad record Try again');

    // Still broken: Try again shows the error again.
    await click(r.container.querySelector('.guard button'));
    expect(r.container.querySelector('.guard')).not.toBeNull();

    broken = false;
    await click(r.container.querySelector('.guard button'));
    expect(r.container.querySelector('.part')?.textContent).toBe('drawn');

    // Broken again, then a new resetKey once it is fixed.
    broken = true;
    await act(async () => setKey(1));
    await act(async () => setKey(2));
    expect(r.container.querySelector('.guard')).not.toBeNull();
    broken = false;
    await act(async () => setKey(3));
    expect(r.container.querySelector('.part')?.textContent).toBe('drawn');
  });
});
