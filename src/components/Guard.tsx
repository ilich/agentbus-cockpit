import React from 'react';
import { Button } from './Controls';
import { Notice } from './Notice';

// What a Guard draws in place of the part that failed: the error, and a way to
// draw that part again.
export type GuardFallback = (error: Error, retry: () => void) => React.ReactNode;

// Guard keeps a render error inside one part of the screen. A record the
// service sent in a shape the cockpit does not expect (a title that is not
// text, say) fails only the row, column or panel that draws it; the rest of
// the cockpit stays. Without one, React drops the whole page.
//
// The part is drawn again on Try again, and whenever resetKey changes: another
// session opened, or the record read again with new data.
export class Guard extends React.Component<
  { children: React.ReactNode; resetKey?: unknown; fallback?: GuardFallback },
  { error: Error | null; key: unknown }
> {
  state = { error: null as Error | null, key: this.props.resetKey };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  static getDerivedStateFromProps(props: { resetKey?: unknown }, state: { error: Error | null; key: unknown }) {
    if (Object.is(props.resetKey, state.key)) return null;
    return { error: null, key: props.resetKey };
  }

  retry = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (this.props.fallback ?? guardNotice)(error, this.retry);
  }
}

// The plain fallback: the error's own words, then Try again.
export const guardNotice: GuardFallback = (error, retry) => (
  <Notice kind="error" className="guard" role="alert">
    {`Could not show this: ${error.message}`}{' '}
    <Button kind="quiet" small onClick={retry}>
      Try again
    </Button>
  </Notice>
);
