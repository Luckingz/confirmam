import sharp from 'sharp';

export interface ElaResult {
  elaDataUrl: string;
  meanDiff: number;
  maxDiff: number;
  hotspotRatio: number;
}

/**
 * Error-Level Analysis (ELA):
 * Recompresses at JPEG quality 90, computes pixel difference, amplifies by 15x.
 * Supporting forensic signal only; never decisive alone.
 */
export async function computeEla(imageBuffer: Buffer): Promise<ElaResult> {
  const { data: origData, info } = await sharp(imageBuffer)
    .removeAlpha()
    .resize({ width: 720, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const jpeg90 = await sharp(origData, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .jpeg({ quality: 90 })
    .toBuffer();

  const { data: recompData } = await sharp(jpeg90)
    .removeAlpha()
    .resize(info.width, info.height, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const diffBuf = Buffer.alloc(origData.length);
  let sumDiff = 0;
  let maxDiff = 0;
  let hotspots = 0;

  for (let i = 0; i < origData.length; i++) {
    const d = Math.abs(origData[i] - recompData[i]);
    sumDiff += d;
    if (d > maxDiff) maxDiff = d;
    if (d > 14) hotspots++;
    diffBuf[i] = Math.min(255, d * 15);
  }

  const elaPng = await sharp(diffBuf, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .png()
    .toBuffer();

  return {
    elaDataUrl: `data:image/png;base64,${elaPng.toString('base64')}`,
    meanDiff: Number((sumDiff / origData.length).toFixed(2)),
    maxDiff,
    hotspotRatio: Number((hotspots / origData.length).toFixed(4)),
  };
}

/**
 * Crops a normalized [x1, y1, x2, y2] box with padding for secondary visual inspection.
 */
export async function cropNormalizedBox(
  imageBuffer: Buffer,
  box: [number, number, number, number],
  pad = 0.03
): Promise<Buffer> {
  const meta = await sharp(imageBuffer).metadata();
  const w = meta.width ?? 800;
  const h = meta.height ?? 1200;

  const x1 = Math.max(0, Math.floor((box[0] - pad) * w));
  const y1 = Math.max(0, Math.floor((box[1] - pad) * h));
  const x2 = Math.min(w, Math.ceil((box[2] + pad) * w));
  const y2 = Math.min(h, Math.ceil((box[3] + pad) * h));

  const width = Math.max(20, x2 - x1);
  const height = Math.max(20, y2 - y1);

  return sharp(imageBuffer).extract({ left: x1, top: y1, width, height }).png().toBuffer();
}
