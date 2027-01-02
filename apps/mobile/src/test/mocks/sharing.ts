/** Fakes of expo-print, expo-sharing and react-native-view-shot (mapped in jest). `shareMock` records what left the app. */
import { File } from './expo-file-system';

export const shareMock = {
  shared: [] as { uri: string; mimeType?: string }[],
  printed: [] as string[],
  /** The last HTML turned into a PDF. */
  html: '',
  fail: false,
};
export function resetSharing(): void {
  shareMock.shared = [];
  shareMock.printed = [];
  shareMock.html = '';
  shareMock.fail = false;
}

const make = (uri: string) => {
  if (shareMock.fail) throw new Error('no space left');
  new File(uri).write('x');
  return uri;
};
export const printToFileAsync = async ({ html }: { html: string }) => {
  shareMock.html = html;
  return { uri: make('file:///cache/Print/a.pdf'), numberOfPages: 1 };
};
export const printAsync = async ({ html }: { html: string }) => {
  shareMock.printed.push(html);
};
export const captureRef = async () => make('file:///cache/shot.png');
export const shareAsync = async (uri: string, options?: { mimeType?: string }) => {
  shareMock.shared.push({ uri, mimeType: options?.mimeType });
};
