import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { getActiveProfile, photoDirName } from '@/database/profiles';

/**
 * Meal photo pipeline: pick/capture → resize + compress locally → keep a copy
 * in app storage (photos never leave the device unless the user taps
 * "Analyze").
 */

/** Long edge for analysis: enough detail for Gemini, a few hundred KB as JPEG. */
const MAX_EDGE = 1024;
const JPEG_QUALITY = 0.7;
export const PHOTO_DIR = 'meal-photos';

export function getPhotoDir(profileId = getActiveProfile().id): Directory {
  return new Directory(Paths.document, photoDirName(profileId));
}

export type PickSource = 'camera' | 'library';

export interface PickedPhoto {
  uri: string;
  width: number;
  height: number;
}

export type PickResult = { status: 'picked'; photo: PickedPhoto } | { status: 'cancelled' } | { status: 'denied' };

export async function pickPhoto(source: PickSource): Promise<PickResult> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return { status: 'denied' };
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return { status: 'cancelled' };
  return { status: 'picked', photo: { uri: asset.uri, width: asset.width, height: asset.height } };
}

export interface PreparedPhoto {
  /** Compressed JPEG in the cache directory. */
  uri: string;
  base64: string;
  width: number;
  height: number;
}

/** Resize so the long edge is at most 1024 px, re-encode as JPEG (drops EXIF/location). */
export async function preparePhoto(photo: PickedPhoto): Promise<PreparedPhoto> {
  const ctx = ImageManipulator.manipulate(photo.uri);
  const longEdge = Math.max(photo.width, photo.height);
  if (longEdge > MAX_EDGE) {
    ctx.resize(photo.width >= photo.height ? { width: MAX_EDGE } : { height: MAX_EDGE });
  }
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });
  if (!saved.base64) throw new Error('Image encoding failed');
  return { uri: saved.uri, base64: saved.base64, width: saved.width, height: saved.height };
}

/** Copy a prepared photo into permanent app storage; returns its file URI. */
export async function keepPhoto(uri: string, name: string): Promise<string> {
  const dir = getPhotoDir();
  if (!dir.exists) dir.create({ intermediates: true });
  const dest = new File(dir, `${name.replace(/[^a-zA-Z0-9-]/g, '')}.jpg`);
  await new File(uri).copy(dest);
  return dest.uri;
}

/** Best-effort delete (e.g. when the user discards an analysis). */
export function deletePhoto(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Not fatal: orphaned photos are cleaned up from Storage settings (M9).
  }
}
