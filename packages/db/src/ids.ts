type IdGenerator = () => string;

/** RFC 4122 v4 from Math.random — fallback only; inject a CSPRNG source. */
const fallback: IdGenerator = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

// No DOM/node lib types here — read the global defensively.
const webCrypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;

let generate: IdGenerator =
  typeof webCrypto?.randomUUID === 'function'
    ? () => webCrypto.randomUUID!()
    : fallback;

/** Override the id source (the app passes expo-crypto's randomUUID). */
export function setIdGenerator(fn: IdGenerator): void {
  generate = fn;
}

export function newId(): string {
  return generate();
}
