import { useEffect, useState } from 'react';
import tinycolor from 'tinycolor2';

// The « Lire » screen takes the colour of the cover it shows. Read from a small copy of
// the image, the lively pixels weighing more than the greys and the paper.

export type Teinte = { jour: string; nuit: string };

/** The app's own blue: no cover, or one that the browser does not let us read. */
const LA_NOTRE: Teinte = { jour: '#c9d3ea', nuit: '#1b2c55' };

const COTE = 24;
const dejaLues = new Map<string, Teinte>();

export const teinteDesPixels = (pixels: ArrayLike<number>): Teinte => {
  let r = 0;
  let g = 0;
  let b = 0;
  let total = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const [x, y, z] = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
    const haut = Math.max(x, y, z);
    const poids = 0.02 + (haut ? (haut - Math.min(x, y, z)) / haut : 0);
    r += x * poids;
    g += y * poids;
    b += z * poids;
    total += poids;
  }
  if (!total) return LA_NOTRE;
  const { h, s } = tinycolor({ r: r / total, g: g / total, b: b / total }).toHsl();
  return {
    jour: tinycolor({ h, s: Math.min(s, 0.42), l: 0.83 }).toHexString(),
    nuit: tinycolor({ h, s: Math.min(s, 0.48), l: 0.2 }).toHexString(),
  };
};

const lire = async (url: string): Promise<Teinte> => {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  const toile = document.createElement('canvas');
  toile.width = COTE;
  toile.height = COTE;
  const dessin = toile.getContext('2d', { willReadFrequently: true })!;
  dessin.drawImage(image, 0, 0, COTE, COTE);
  return teinteDesPixels(dessin.getImageData(0, 0, COTE, COTE).data);
};

export const useTeinte = (url: string | null | undefined): Teinte => {
  const [teinte, setTeinte] = useState<Teinte>(() => (url && dejaLues.get(url)) || LA_NOTRE);
  useEffect(() => {
    let fini = false;
    const poser = (t: Teinte) => {
      if (url) dejaLues.set(url, t);
      if (!fini) setTeinte(t);
    };
    const connue = url ? dejaLues.get(url) : LA_NOTRE;
    if (connue) setTeinte(connue);
    else
      lire(url!).then(poser, () => {
        if (!fini) setTeinte(LA_NOTRE);
      });
    return () => {
      fini = true;
    };
  }, [url]);
  return teinte;
};
