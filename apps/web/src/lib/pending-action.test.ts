import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FinalMealClient } from '@finalmeal/api';
import {
  consumeStarted,
  encodeAction,
  markStarted,
  parseAction,
  runPendingAction,
  safeNext,
} from './pending-action';

const DISH = '0b6f1a52-3c1e-4d2a-9a43-1d6f0c9a7e11';
const PICK = '5c1d3e7a-8b2f-4c60-b1d4-2e9a7f3c6b05';
const USER = 'a3f7c2d1-6e48-4b9a-8c15-7d2e0b4f9a63';

describe('parseAction / encodeAction', () => {
  it('round-trips each kind', () => {
    for (const a of [
      { kind: 'save', dishId: DISH, pickId: PICK },
      { kind: 'follow', userId: USER },
      { kind: 'report' },
      { kind: 'join' },
    ] as const) {
      expect(parseAction(encodeAction(a))).toEqual(a);
    }
    expect(encodeAction({ kind: 'save', dishId: DISH, pickId: PICK })).toBe(`save.${DISH}.${PICK}`);
    expect(encodeAction({ kind: 'follow', userId: USER })).toBe(`follow.${USER}`);
    expect(encodeAction({ kind: 'join' })).toBe('join');
    expect(encodeAction({ kind: 'report' })).toBe('report');
  });

  it('turns anything malformed into join', () => {
    for (const bad of [
      null,
      '',
      'save.x.y',
      `save.${DISH}`,
      `save.${DISH}.${PICK}.extra`,
      'follow.',
      'follow.not-a-uuid',
      'drop.table',
      `follow.${USER}.x`,
      'JOIN',
    ]) {
      expect(parseAction(bad)).toEqual({ kind: 'join' });
    }
  });
});

describe('safeNext', () => {
  it('keeps a list path and nothing else', () => {
    expect(safeNext('/l/josies-vancouver')).toBe('/l/josies-vancouver');
    expect(safeNext('https://evil.example/l/x')).toBe('/');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('/l/../admin')).toBe('/');
    expect(safeNext('/l/josies-vancouver?x=1')).toBe('/');
    expect(safeNext(null)).toBe('/');
    expect(safeNext('')).toBe('/');
  });
});

describe('runPendingAction', () => {
  const clientWith = (data: unknown, error: { message: string; code: string } | null = null) => {
    const rpc = vi.fn().mockResolvedValue({ data, error });
    return { client: { rpc } as unknown as FinalMealClient, rpc };
  };

  it('saves the dish through the pick', async () => {
    const { client, rpc } = clientWith(null);
    expect(await runPendingAction(client, { kind: 'save', dishId: DISH, pickId: PICK })).toBe(
      'saved',
    );
    expect(rpc).toHaveBeenCalledWith('save_dish', { p_dish_id: DISH, p_via_pick_id: PICK });
  });

  it('leaves a report for the dialog, calling nothing', async () => {
    const { client, rpc } = clientWith(null);
    expect(await runPendingAction(client, { kind: 'report' })).toBe('none');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('follows a public account', async () => {
    const { client, rpc } = clientWith('active');
    expect(await runPendingAction(client, { kind: 'follow', userId: USER })).toBe('followed');
    expect(rpc).toHaveBeenCalledWith('follow_user', { p_user_id: USER });
  });

  it('reports a request to a private account', async () => {
    const { client } = clientWith('requested');
    expect(await runPendingAction(client, { kind: 'follow', userId: USER })).toBe('requested');
  });

  it('does nothing for join', async () => {
    const { client, rpc } = clientWith(null);
    expect(await runPendingAction(client, { kind: 'join' })).toBe('none');
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('the same-tab started marker', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const follow = { kind: 'follow', userId: '11111111-1111-4111-8111-111111111111' } as const;
  const other = { kind: 'follow', userId: '22222222-2222-4222-8222-222222222222' } as const;

  it('matches the action and list it was set for, once', () => {
    markStarted(follow, '/l/a-list');
    expect(consumeStarted(follow, '/l/a-list')).toBe(true);
    expect(consumeStarted(follow, '/l/a-list')).toBe(false);
  });

  it('does not match a different action or list, and is spent anyway', () => {
    markStarted(follow, '/l/a-list');
    expect(consumeStarted(other, '/l/a-list')).toBe(false);
    expect(consumeStarted(follow, '/l/a-list')).toBe(false);
    markStarted(follow, '/l/a-list');
    expect(consumeStarted(follow, '/l/b-list')).toBe(false);
  });

  it('is absent when nothing was set', () => {
    expect(consumeStarted(follow, '/l/a-list')).toBe(false);
  });
});
