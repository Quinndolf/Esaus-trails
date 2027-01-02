import { unzip } from 'fflate';

const IMAGE = /\.(jpe?g|heic|heif|png|webp)$/i;
const MAX_BYTES = 150 * 1024 * 1024;

export const isZip = (f: { name: string; type: string }) => /\.zip$/i.test(f.name) || /zip/i.test(f.type);

function readBytes(file: Blob): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer().then((b) => new Uint8Array(b));
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(file);
  });
}

/**
 * Pictures inside a zip, as files with their bytes untouched. A zip is not a "media" file, so Android hands it
 * over as-is, and the pictures inside keep the location the camera saved.
 */
export async function imagesFromZip(zip: Blob): Promise<File[]> {
  const bytes = await readBytes(zip);
  const entries = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    let total = 0;
    unzip(
      bytes,
      {
        filter: (f) => {
          const ok = IMAGE.test(f.name) && !/(^|\/)__MACOSX\//.test(f.name) && total + f.originalSize <= MAX_BYTES;
          if (ok) total += f.originalSize;
          return ok;
        },
      },
      (err, data) => (err ? reject(err) : resolve(data)),
    );
  });
  return Object.entries(entries).map(([path, data]) => {
    const name = path.split('/').pop() ?? path;
    const ext = name.split('.').pop()!.toLowerCase();
    const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext.startsWith('hei') ? 'image/heic' : 'image/jpeg';
    return new File([data as unknown as BlobPart], name, { type });
  });
}

/** Swaps any zips in a list of picked files for the pictures inside them. */
export async function expandZips(files: File[]): Promise<File[]> {
  const out: File[] = [];
  for (const f of files) {
    if (!isZip(f)) {
      out.push(f);
      continue;
    }
    try {
      out.push(...(await imagesFromZip(f)));
    } catch {
      /* not a readable zip: skip it */
    }
  }
  return out;
}
