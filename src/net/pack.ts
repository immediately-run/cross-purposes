// A copy of the match is some 40 KB of JSON; squeezed, a fifth of that.
const toBase64 = (bytes: Uint8Array): string => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(out);
};

export async function pack(value: unknown): Promise<string> {
  const text = JSON.stringify(value);
  if (typeof CompressionStream === 'undefined') return `j${text}`;
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return `z${toBase64(new Uint8Array(await new Response(stream).arrayBuffer()))}`;
}

export async function unpackText<T>(data: string): Promise<T> {
  if (data[0] === 'j') return JSON.parse(data.slice(1)) as T;
  const bytes = Uint8Array.from(atob(data.slice(1)), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text()) as T;
}
