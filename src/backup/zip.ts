import { strFromU8, strToU8, unzipSync, zip } from 'fflate';

export type ZipFunction = (files: Record<string, Uint8Array>) => Promise<Uint8Array>;

export const zipFiles: ZipFunction = files => new Promise((resolve, reject) => {
  zip(files, { level: 6 }, (error, data) => {
    if (error) reject(error);
    else resolve(data);
  });
});

export function unzipFiles(bytes: Uint8Array): Record<string, Uint8Array> {
  return unzipSync(bytes);
}

export function readTextFile(files: Record<string, Uint8Array>, path: string): string {
  const entry = files[path];
  if (!entry) throw new Error(`O ZIP não contém ${path}.`);
  return strFromU8(entry);
}

export { strToU8 };
