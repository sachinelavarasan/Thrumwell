/**
 * The phone's own speech recognition, as in Kanakkukit. Installs from before
 * expo-speech-recognition was added don't have it: there this is null and the
 * voice buttons stay hidden. Importing the package without its native part throws.
 */
import { requireOptionalNativeModule } from 'expo';

type SpeechModule = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;

function load(): SpeechModule | null {
  try {
    if (!requireOptionalNativeModule('ExpoSpeechRecognition')) return null;
    return (require('expo-speech-recognition') as typeof import('expo-speech-recognition')).ExpoSpeechRecognitionModule;
  } catch {
    return null;
  }
}

export const speech = load();
export const canSpeak = speech !== null;
