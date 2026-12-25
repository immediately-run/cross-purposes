// A room is one random code in the invite link. Everything public about it is derived from the
// code: the meeting point the relays see, and the key that hides what is said there.
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
const CODE_LENGTH = 16;

export interface Room {
  code: string;
  /** Where host and guests find each other; says nothing about the code. */
  topic: string;
  seal: (message: unknown) => Promise<string>;
  /** Null for anything not sealed with this room's key. */
  unseal: (text: string) => Promise<unknown>;
}

function randomText(length: number): string {
  let out = '';
  while (out.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length))) {
      // Skip the uneven tail of the byte range, so every letter is equally likely.
      if (byte < 248 && out.length < length) out += ALPHABET[byte % ALPHABET.length];
    }
  }
  return out;
}

export const createCode = (): string => randomText(CODE_LENGTH);
export const createId = (): string => randomText(12);

/** The room code in an app path such as `/j/abcd…`, or null. */
export function codeFromPath(path: string): string | null {
  const match = /^\/?j\/([0-9a-z]+)\/?$/.exec(path);
  return match && match[1].length === CODE_LENGTH ? match[1] : null;
}

const digest = async (text: string): Promise<ArrayBuffer> =>
  crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

const toBase64 = (bytes: Uint8Array): string => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function openRoom(code: string): Promise<Room> {
  const topicBytes = new Uint8Array(await digest(`cross-purposes/topic/${code}`));
  const topic = Array.from(topicBytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
  const key = await crypto.subtle.importKey('raw', await digest(`cross-purposes/key/${code}`), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
  return {
    code,
    topic,
    async seal(message) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = new TextEncoder().encode(JSON.stringify(message));
      const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
      const out = new Uint8Array(iv.length + sealed.length);
      out.set(iv);
      out.set(sealed, iv.length);
      return toBase64(out);
    },
    async unseal(text) {
      try {
        const bytes = fromBase64(text);
        const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
        return JSON.parse(new TextDecoder().decode(data));
      } catch {
        return null;
      }
    },
  };
}
