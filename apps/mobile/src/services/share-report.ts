/**
 * Hands a report to another app. Files are made on the phone, in a cache
 * folder that holds only the latest one, and go nowhere until the user picks
 * where in the system share sheet.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

/** A4 in points. */
const PAGE = { width: 595, height: 842 };

/** Move a made file under a readable name, replacing the last shared report. */
async function named(madeUri: string, name: string): Promise<string> {
  const dir = new Directory(Paths.cache, 'reports');
  if (dir.exists) dir.delete();
  dir.create();
  const made = new File(madeUri);
  const out = new File(dir, name);
  await made.copy(out);
  made.delete();
  return out.uri;
}

export async function shareImage(view: RefObject<View | null>, name: string): Promise<void> {
  const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' });
  await Sharing.shareAsync(await named(uri, `${name}.png`), { mimeType: 'image/png', dialogTitle: 'Share report' });
}

export async function sharePdf(html: string, name: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html, ...PAGE });
  await Sharing.shareAsync(await named(uri, `${name}.pdf`), { mimeType: 'application/pdf', dialogTitle: 'Share report' });
}

export const printReport = (html: string): Promise<void> => Print.printAsync({ html });
