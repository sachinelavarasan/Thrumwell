/**
 * In-memory fake of expo-file-system's File/Directory API (mapped in jest).
 * `fsMock` exposes the store and lets tests program the system pickers.
 */
type Content = Uint8Array;

export const fsMock = {
  files: new Map<string, Content>(),
  dirs: new Set<string>(['file:///doc']),
  /** Folder returned by Directory.pickDirectoryAsync (null = user cancels). */
  pickedFolder: 'file:///picked' as string | null,
  /** File returned by File.pickFileAsync (null = user cancels). */
  pickedFile: null as string | null,
};

export function resetFileSystem(): void {
  fsMock.files.clear();
  fsMock.dirs = new Set(['file:///doc']);
  fsMock.pickedFolder = 'file:///picked';
  fsMock.pickedFile = null;
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const join = (parts: (string | File | Directory)[]) => {
  const raw = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
  const m = /^([a-z]+:\/\/\/?)(.*)$/.exec(raw);
  const [scheme, rest] = m ? [m[1]!, m[2]!] : ['', raw];
  return scheme + rest.replace(/\/{2,}/g, '/').replace(/\/$/, '');
};

export class File {
  readonly uri: string;
  constructor(...parts: (string | File | Directory)[]) {
    this.uri = join(parts);
  }
  get name() {
    return this.uri.split('/').pop() ?? '';
  }
  get exists() {
    return fsMock.files.has(this.uri);
  }
  get size() {
    return fsMock.files.get(this.uri)?.length ?? 0;
  }
  write(content: string | Uint8Array) {
    fsMock.files.set(this.uri, typeof content === 'string' ? enc.encode(content) : new Uint8Array(content));
  }
  bytesSync() {
    const b = fsMock.files.get(this.uri);
    if (!b) throw new Error(`No such file: ${this.uri}`);
    return b;
  }
  textSync() {
    return dec.decode(this.bytesSync());
  }
  async text() {
    return this.textSync();
  }
  delete() {
    fsMock.files.delete(this.uri);
  }
  async copy(dest: File) {
    fsMock.files.set(dest.uri, this.bytesSync());
  }
  static async pickFileAsync() {
    return fsMock.pickedFile ? { canceled: false, result: new File(fsMock.pickedFile) } : { canceled: true, result: null };
  }
}

export class Directory {
  readonly uri: string;
  constructor(...parts: (string | File | Directory)[]) {
    this.uri = join(parts);
  }
  get name() {
    return this.uri.split('/').pop() ?? '';
  }
  get exists() {
    return fsMock.dirs.has(this.uri);
  }
  create() {
    fsMock.dirs.add(this.uri);
  }
  delete() {
    fsMock.dirs.delete(this.uri);
    for (const k of [...fsMock.files.keys()]) if (k.startsWith(`${this.uri}/`)) fsMock.files.delete(k);
  }
  list(): (File | Directory)[] {
    return [...fsMock.files.keys()]
      .filter((k) => k.startsWith(`${this.uri}/`) && !k.slice(this.uri.length + 1).includes('/'))
      .map((k) => new File(k));
  }
  createFile(name: string) {
    const f = new File(this, name);
    f.write('');
    return f;
  }
  static async pickDirectoryAsync() {
    if (!fsMock.pickedFolder) throw new Error('User cancelled the folder picker');
    fsMock.dirs.add(fsMock.pickedFolder);
    return new Directory(fsMock.pickedFolder);
  }
}

export const Paths = {
  get document() {
    return new Directory('file:///doc');
  },
  get cache() {
    return new Directory('file:///cache');
  },
};
