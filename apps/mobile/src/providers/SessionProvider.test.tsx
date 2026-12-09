import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { getMyProfile } from '@finalmeal/api';
import type { FinalMealClient, MyProfile } from '@finalmeal/api';
import { attestOncePerLaunch, forgetAttestation } from '../lib/attestation';
import { setCrashUser } from '../lib/crash-reports';
import { registerForPushIfAvailable } from '../lib/push';
import { readCached, saveCached } from '../lib/offline-cache';
import { SessionProvider, useSession } from './SessionProvider';
import { clearJustOnboarded, markJustOnboarded, useJustOnboarded } from '../state/landing';
import { setFollowState, useFollowState } from '../state/follow-store';
import { setSavedState, useSave } from '../state/save';
import type { SessionState } from './SessionProvider';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getMyProfile: jest.fn(),
}));
const mockGetMyProfile = jest.mocked(getMyProfile);
jest.mock('../lib/push', () => ({ registerForPushIfAvailable: jest.fn() }));
const mockRegisterPush = jest.mocked(registerForPushIfAvailable);
jest.mock('../lib/crash-reports', () => ({ setCrashUser: jest.fn() }));
const mockSetCrashUser = jest.mocked(setCrashUser);
jest.mock('../lib/attestation', () => ({
  attestOncePerLaunch: jest.fn(),
  forgetAttestation: jest.fn(),
}));
const mockForget = jest.mocked(forgetAttestation);
const mockAttest = jest.mocked(attestOncePerLaunch);

const PROFILE: MyProfile = {
  id: 'u1',
  username: 'josie',
  displayName: 'Josie',
  bio: null,
  avatarUrl: null,
  homeCity: null,
  showHomeCity: true,
  visibility: 'public',
  onboarded: true,
  counts: { followers: 0, following: 0, dishes: 0 },
};

type Listener = (event: string, session: unknown) => void;

const VALID_USER = { data: { user: { id: 'u1' } }, error: null };

function fakeClient(initial: unknown, getUserResult: unknown = VALID_USER) {
  let listener: Listener = () => {};
  let current = initial;
  const unsubscribe = jest.fn();
  const getUser = jest.fn().mockResolvedValue(getUserResult);
  const signOut = jest.fn(async () => {
    current = null;
    listener('SIGNED_OUT', null);
    return { error: null };
  });
  const client = {
    auth: {
      getSession: async () => ({ data: { session: current }, error: null }),
      getUser,
      signOut,
      onAuthStateChange: (cb: Listener) => {
        listener = cb;
        cb('INITIAL_SESSION', initial);
        return { data: { subscription: { unsubscribe } } };
      },
    },
  } as unknown as FinalMealClient;
  return {
    client,
    emit: (event: string, s: unknown) => {
      current = s;
      listener(event, s);
    },
    unsubscribe,
    getUser,
    signOut,
  };
}

const SESSION = { user: { id: 'u1' } };

let latest: SessionState;

function Probe() {
  latest = useSession();
  const { session, profile, loading, error, refreshProfile } = latest;
  return (
    <>
      <Text testID="state">
        {JSON.stringify({
          session: session !== null,
          profile: profile?.username ?? null,
          loading,
          error,
        })}
      </Text>
      <Pressable testID="refresh" onPress={() => refreshProfile().catch(() => {})} />
    </>
  );
}

const state = () => JSON.parse(String(screen.getByTestId('state').props.children));

describe('SessionProvider', () => {
  describe('crash reports user', () => {
    it('sets the profile id on sign-in and clears it on sign-out', async () => {
      mockGetMyProfile.mockResolvedValue(PROFILE);
      mockSetCrashUser.mockClear();
      const { client, emit } = fakeClient(null);
      await render(
        <SessionProvider client={client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(mockSetCrashUser).toHaveBeenCalledWith(null));
      await act(async () => emit('SIGNED_IN', SESSION));
      await waitFor(() => expect(mockSetCrashUser).toHaveBeenLastCalledWith('u1'));
      await act(async () => emit('SIGNED_OUT', null));
      await waitFor(() => expect(mockSetCrashUser).toHaveBeenLastCalledWith(null));
    });
  });

  beforeEach(async () => {
    await AsyncStorage.clear();
    mockGetMyProfile.mockReset();
    mockRegisterPush.mockReset();
    mockRegisterPush.mockResolvedValue('unavailable');
    mockAttest.mockReset();
  });

  describe('device attestation', () => {
    it('runs once an onboarded profile has loaded', async () => {
      mockGetMyProfile.mockResolvedValue(PROFILE);
      const { client } = fakeClient(SESSION);
      await render(
        <SessionProvider client={client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(mockAttest).toHaveBeenCalledWith(client, 'u1'));
    });

    it('does not run while onboarding, signed out, or after a failed load', async () => {
      // Push registration runs right after a profile loads, so it proves the load finished.
      mockGetMyProfile.mockResolvedValue({ ...PROFILE, onboarded: false });
      const view = await render(
        <SessionProvider client={fakeClient(SESSION).client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(mockRegisterPush).toHaveBeenCalled());
      expect(state().profile).toBe('josie');
      expect(mockAttest).not.toHaveBeenCalled();
      await view.unmount();
      const signedOut = await render(
        <SessionProvider client={fakeClient(null).client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(state().loading).toBe(false));
      expect(state().session).toBe(false);
      await signedOut.unmount();
      await AsyncStorage.clear();
      mockGetMyProfile.mockRejectedValue(new TypeError('fetch failed'));
      await render(
        <SessionProvider client={fakeClient(SESSION).client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(state().error).not.toBeNull());
      expect(mockAttest).not.toHaveBeenCalled();
    });

    it('runs when onboarding finishes in this launch, once', async () => {
      mockGetMyProfile.mockResolvedValue({ ...PROFILE, onboarded: false });
      const { client } = fakeClient(SESSION);
      await render(
        <SessionProvider client={client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(mockRegisterPush).toHaveBeenCalled());
      expect(mockAttest).not.toHaveBeenCalled();
      mockGetMyProfile.mockResolvedValue({ ...PROFILE, onboarded: true });
      await fireEvent.press(screen.getByTestId('refresh'));
      await waitFor(() => expect(mockAttest).toHaveBeenCalledWith(client, 'u1'));
      await fireEvent.press(screen.getByTestId('refresh'));
      await waitFor(() => expect(mockGetMyProfile).toHaveBeenCalledTimes(3));
      // Let the refresh's state update land inside act before asserting.
      await act(async () => {
        await Promise.resolve();
      });
      expect(mockAttest).toHaveBeenCalledTimes(1);
    });
  });

  describe('push registration', () => {
    it('is offered once the signed-in person has a profile', async () => {
      mockGetMyProfile.mockResolvedValue(PROFILE);
      const { client } = fakeClient(SESSION);
      await render(
        <SessionProvider client={client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(mockRegisterPush).toHaveBeenCalledWith(client));
      expect(mockRegisterPush).toHaveBeenCalledTimes(1);
    });

    it('is not offered when signed out, when there is no profile yet, or when the profile fails', async () => {
      const signedOut = fakeClient(null);
      const view = await render(
        <SessionProvider client={signedOut.client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(state().loading).toBe(false));
      await view.unmount();
      mockGetMyProfile.mockResolvedValue(null);
      const noProfile = fakeClient(SESSION);
      const view2 = await render(
        <SessionProvider client={noProfile.client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(state().loading).toBe(false));
      await view2.unmount();
      mockGetMyProfile.mockRejectedValue(new TypeError('fetch failed'));
      await render(
        <SessionProvider client={fakeClient(SESSION).client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(state().error).not.toBeNull());
      expect(mockRegisterPush).not.toHaveBeenCalled();
    });
  });

  it('is loading, then exposes the profile for a signed-in person', async () => {
    mockGetMyProfile.mockResolvedValue(PROFILE);
    const { client } = fakeClient(SESSION);
    await render(
      <SessionProvider client={client}>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(state().loading).toBe(false));
    expect(state()).toEqual({ session: true, profile: 'josie', loading: false, error: null });
  });

  it('is not loading, with no session, when signed out', async () => {
    const { client } = fakeClient(null);
    await render(
      <SessionProvider client={client}>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(state().loading).toBe(false));
    expect(state()).toEqual({ session: false, profile: null, loading: false, error: null });
    expect(mockGetMyProfile).not.toHaveBeenCalled();
  });

  it('exposes a friendly message when the profile cannot be loaded', async () => {
    mockGetMyProfile.mockRejectedValue(new TypeError('fetch failed'));
    const { client } = fakeClient(SESSION);
    await render(
      <SessionProvider client={client}>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(state().loading).toBe(false));
    expect(state().error).toBe('Can’t reach the kitchen right now.');
    expect(state().profile).toBeNull();
    expect(state().session).toBe(true);
  });

  it('clears the error when a later refresh succeeds', async () => {
    mockGetMyProfile.mockRejectedValueOnce(new TypeError('fetch failed'));
    mockGetMyProfile.mockResolvedValueOnce(PROFILE);
    const { client } = fakeClient(SESSION);
    await render(
      <SessionProvider client={client}>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(state().error).not.toBeNull());
    await fireEvent.press(screen.getByTestId('refresh'));
    await waitFor(() => expect(state().profile).toBe('josie'));
    expect(state().error).toBeNull();
  });

  it('drops the profile when the session ends, and unsubscribes on unmount', async () => {
    mockGetMyProfile.mockResolvedValue(PROFILE);
    const { client, emit, unsubscribe } = fakeClient(SESSION);
    const view = await render(
      <SessionProvider client={client}>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(state().profile).toBe('josie'));
    await act(async () => emit('SIGNED_OUT', null));
    expect(state()).toEqual({ session: false, profile: null, loading: false, error: null });
    await view.unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('ends First landing when the session ends, so the next person does not see it', async () => {
    const { client, emit } = fakeClient(SESSION);
    mockGetMyProfile.mockResolvedValue(PROFILE);
    let flag = false;
    function Flag() {
      flag = useJustOnboarded();
      return null;
    }
    await render(
      <SessionProvider client={client}>
        <Probe />
        <Flag />
      </SessionProvider>,
    );
    await act(async () => markJustOnboarded());
    expect(flag).toBe(true);
    await act(async () => emit('SIGNED_OUT', null));
    expect(flag).toBe(false);
    clearJustOnboarded();
  });

  it('forgets saved and follow states when the session ends, so the next person starts clean', async () => {
    const { client, emit } = fakeClient(SESSION);
    mockGetMyProfile.mockResolvedValue(PROFILE);
    let saved = false;
    let follow = 'none';
    function Held() {
      saved = useSave('dish-1', 'pick-1', false).saved;
      follow = useFollowState('person-1', 'none');
      return null;
    }
    await render(
      <SessionProvider client={client}>
        <Probe />
        <Held />
      </SessionProvider>,
    );
    await act(async () => {
      setSavedState('dish-1', true);
      setFollowState('person-1', 'active');
    });
    expect(saved).toBe(true);
    expect(follow).toBe('active');
    await act(async () => emit('SIGNED_OUT', null));
    expect(saved).toBe(false);
    expect(follow).toBe('none');
  });

  it('refreshProfile finds the profile in the same tick as a sign-in', async () => {
    mockGetMyProfile.mockResolvedValue(PROFILE);
    const { client, emit } = fakeClient(null);
    await render(
      <SessionProvider client={client}>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(state().loading).toBe(false));

    let refreshed: Promise<MyProfile | null> | undefined;
    await act(async () => {
      emit('SIGNED_IN', SESSION);
      // Before React has rendered the new session.
      refreshed = latest.refreshProfile();
    });
    await expect(refreshed).resolves.toEqual(PROFILE);
    await waitFor(() => expect(state().profile).toBe('josie'));
  });

  it('refreshProfile resolves null when signed in but no profile exists yet', async () => {
    mockGetMyProfile.mockResolvedValue(null);
    const { client } = fakeClient(SESSION);
    await render(
      <SessionProvider client={client}>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(state().loading).toBe(false));
    await act(async () => {
      await expect(latest.refreshProfile()).resolves.toBeNull();
    });
    expect(state().error).toBeNull();
  });

  it('refreshProfile rejects, rather than resolving null, when the load fails', async () => {
    mockGetMyProfile.mockResolvedValueOnce(PROFILE);
    const { client } = fakeClient(SESSION);
    await render(
      <SessionProvider client={client}>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(state().profile).toBe('josie'));
    // No saved copy to fall back on (a saved copy would be used instead of failing).
    await waitFor(async () => expect(await readCached('u1', 'profile')).not.toBeNull());
    await AsyncStorage.clear();

    mockGetMyProfile.mockRejectedValueOnce(new TypeError('fetch failed'));
    let failure: unknown;
    await act(async () => {
      await latest.refreshProfile().catch((e: unknown) => (failure = e));
    });
    expect(failure).toBeInstanceOf(TypeError);
    expect(state().error).toBe('Can’t reach the kitchen right now.');
    // The last good profile is kept.
    expect(state().profile).toBe('josie');
  });

  describe('a stored session is checked with the server at launch', () => {
    it('signs out on this device, without loading a profile, when the account is gone', async () => {
      const gone = {
        data: { user: null },
        error: {
          name: 'AuthApiError',
          message: 'User from sub claim in JWT does not exist',
          status: 403,
        },
      };
      const { client, getUser, signOut } = fakeClient(SESSION, gone);
      await render(
        <SessionProvider client={client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: 'local' }));
      await waitFor(() => expect(state().loading).toBe(false));
      expect(getUser).toHaveBeenCalledTimes(1);
      expect(state()).toEqual({ session: false, profile: null, loading: false, error: null });
      expect(mockGetMyProfile).not.toHaveBeenCalled();
      expect(mockForget).toHaveBeenCalledWith('u1');
    });

    it('keeps the session and shows the friendly error when the server cannot be reached', async () => {
      const offline = {
        data: { user: null },
        error: { name: 'AuthRetryableFetchError', message: 'fetch failed', status: 0 },
      };
      mockGetMyProfile.mockRejectedValue(new TypeError('fetch failed'));
      const { client, signOut } = fakeClient(SESSION, offline);
      await render(
        <SessionProvider client={client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(state().loading).toBe(false));
      expect(signOut).not.toHaveBeenCalled();
      expect(state().session).toBe(true);
      expect(state().error).toBe('Can’t reach the kitchen right now.');
    });

    it('stays loading until the check finishes, then loads the profile', async () => {
      mockGetMyProfile.mockResolvedValue(PROFILE);
      const { client, getUser } = fakeClient(SESSION);
      let release: (value: unknown) => void = () => {};
      getUser.mockReturnValue(new Promise((resolve) => (release = resolve)));
      await render(
        <SessionProvider client={client}>
          <Probe />
        </SessionProvider>,
      );
      expect(state().loading).toBe(true);
      expect(mockGetMyProfile).not.toHaveBeenCalled();
      await act(async () => release(VALID_USER));
      await waitFor(() => expect(state().profile).toBe('josie'));
    });
  });
  describe('offline viewing', () => {
    const cacheKeys = async (userId: string) =>
      (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(`cache:v1:${userId}:`));

    it('saves the profile after each good load', async () => {
      mockGetMyProfile.mockResolvedValue(PROFILE);
      await render(
        <SessionProvider client={fakeClient(SESSION).client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(state().profile).toBe('josie'));
      await waitFor(async () =>
        expect((await readCached('u1', 'profile'))?.value).toEqual(PROFILE),
      );
      expect(latest.profileFromCache).toBe(false);
    });

    it('falls back to the saved profile when the network is down, so the app can open', async () => {
      await saveCached('u1', 'profile', PROFILE);
      mockGetMyProfile.mockRejectedValue(new TypeError('fetch failed'));
      await render(
        <SessionProvider client={fakeClient(SESSION).client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(state().loading).toBe(false));
      expect(state().profile).toBe('josie');
      expect(state().error).toBeNull();
      expect(latest.profileFromCache).toBe(true);
      // The cache an offline launch needs is not wiped by the launch-time change to this person.
      expect(await readCached('u1', 'profile')).not.toBeNull();
    });

    it('a good refresh replaces the saved copy and clears profileFromCache', async () => {
      await saveCached('u1', 'profile', PROFILE);
      mockGetMyProfile.mockRejectedValueOnce(new TypeError('fetch failed'));
      await render(
        <SessionProvider client={fakeClient(SESSION).client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(latest.profileFromCache).toBe(true));
      mockGetMyProfile.mockResolvedValue({ ...PROFILE, username: 'josie2' });
      await fireEvent.press(screen.getByTestId('refresh'));
      await waitFor(() => expect(latest.profileFromCache).toBe(false));
      expect(state().profile).toBe('josie2');
    });

    it('shows the existing error for a failure that is not the network, or with no saved copy', async () => {
      await saveCached('u1', 'profile', PROFILE);
      mockGetMyProfile.mockRejectedValue(new Error('boom'));
      const view = await render(
        <SessionProvider client={fakeClient(SESSION).client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(state().error).not.toBeNull());
      expect(state().profile).toBeNull();
      await view.unmount();
      await AsyncStorage.clear();
      mockGetMyProfile.mockRejectedValue(new TypeError('fetch failed'));
      await render(
        <SessionProvider client={fakeClient(SESSION).client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(state().error).toBe('Can’t reach the kitchen right now.'));
      expect(latest.profileFromCache).toBe(false);
    });

    it('signing out removes the first person’s cache, and the next person never gets it', async () => {
      mockGetMyProfile.mockResolvedValue(PROFILE);
      const { client, emit } = fakeClient(SESSION);
      await render(
        <SessionProvider client={client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(async () => expect(await cacheKeys('u1')).not.toHaveLength(0));
      await saveCached('u1', 'feed', ['a']);
      await act(async () => emit('SIGNED_OUT', null));
      await waitFor(async () => expect(await cacheKeys('u1')).toEqual([]));
      // Person B signs in on the same phone and cannot reach the network: A's profile is not shown.
      mockGetMyProfile.mockRejectedValue(new TypeError('fetch failed'));
      await act(async () => emit('SIGNED_IN', { user: { id: 'u2' } }));
      await waitFor(() => expect(state().error).toBe('Can’t reach the kitchen right now.'));
      expect(state().profile).toBeNull();
      expect(await cacheKeys('u1')).toEqual([]);
    });

    it('does not use up the launch’s attestation on a saved profile; it runs after the first good refresh', async () => {
      await saveCached('u1', 'profile', PROFILE);
      mockGetMyProfile.mockRejectedValueOnce(new TypeError('fetch failed'));
      const { client } = fakeClient(SESSION);
      await render(
        <SessionProvider client={client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(() => expect(latest.profileFromCache).toBe(true));
      expect(mockAttest).not.toHaveBeenCalled();
      mockGetMyProfile.mockResolvedValue(PROFILE);
      await fireEvent.press(screen.getByTestId('refresh'));
      await waitFor(() => expect(mockAttest).toHaveBeenCalledWith(client, 'u1'));
    });

    it('clears leftover copies when the launch finds nobody signed in', async () => {
      await saveCached('old', 'feed', ['x']);
      await render(
        <SessionProvider client={fakeClient(null).client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(async () => expect(await cacheKeys('old')).toEqual([]));
    });

    it('switching straight from one person to another clears the first person’s cache', async () => {
      mockGetMyProfile.mockResolvedValue(PROFILE);
      const { client, emit } = fakeClient(SESSION);
      await render(
        <SessionProvider client={client}>
          <Probe />
        </SessionProvider>,
      );
      await waitFor(async () => expect(await cacheKeys('u1')).not.toHaveLength(0));
      mockGetMyProfile.mockResolvedValue({ ...PROFILE, id: 'u2', username: 'mike' });
      await act(async () => emit('SIGNED_IN', { user: { id: 'u2' } }));
      await waitFor(() => expect(state().profile).toBe('mike'));
      expect(await cacheKeys('u1')).toEqual([]);
    });
  });
});
