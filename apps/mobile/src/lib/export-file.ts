import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useCallback, useRef, useState } from 'react';
import { exportFileName, exportMyData, friendlyMessage } from '@finalmeal/api';
import type { FinalMealExport } from '@finalmeal/api';
import { useSession } from '../providers/SessionProvider';
import { appLinkOrigin } from './link-origin';
import { getSupabase } from './supabase';

/** Writes the download as pretty JSON in the cache folder, then opens the share sheet for it. */
export async function saveAndShareExport(data: FinalMealExport, fileName: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(JSON.stringify(data, null, 2));
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Your Final Meal data',
  });
}

export interface DownloadMyData {
  /** True while the download is being prepared and shared. */
  busy: boolean;
  /** Friendly copy for the last failure (the daily limit included); null otherwise. */
  error: string | null;
  /** Prepares the download and opens the share sheet. One at a time; a second call does nothing. */
  download: () => Promise<void>;
}

/** Download my data, shared by Privacy & safety and Delete account. */
export function useDownloadMyData(): DownloadMyData {
  const { profile } = useSession();
  const username = profile?.username ?? 'me';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const download = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      const data = await exportMyData(getSupabase(), appLinkOrigin());
      await saveAndShareExport(data, exportFileName(username, new Date()));
    } catch (e) {
      setError(friendlyMessage(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [username]);

  return { busy, error, download };
}
