import { describe, expect, it, vi } from 'vitest';
import { failureWatch } from './failures';

describe('failureWatch', () => {
  it('fails at once for an error before the style has loaded', () => {
    const onFail = vi.fn();
    const watch = failureWatch(onFail);
    watch.error();
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('puts up with a couple of tile errors after the style has loaded, then fails on the third', () => {
    const onFail = vi.fn();
    const watch = failureWatch(onFail);
    watch.styleLoaded();
    watch.error();
    watch.error();
    expect(onFail).not.toHaveBeenCalled();
    watch.error();
    expect(onFail).toHaveBeenCalledTimes(1);
    watch.error();
    expect(onFail).toHaveBeenCalledTimes(1);
  });
});
