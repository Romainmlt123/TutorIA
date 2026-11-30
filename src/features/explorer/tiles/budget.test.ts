import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import { nodeSprites, PRERENDERED_MAPS } from '.';

/*
 * Budgets des cartes pré-rendues, lus dans les fichiers : en test, une image importée n'est qu'un
 * nombre, on suit donc les `require` des modules générés jusqu'aux fichiers eux-mêmes.
 */

/** Poids compressé hors contexte, nombre de tuiles et poids décodé avec contexte. */
const REGION_MAX_BYTES = 2_600_000;
const REGION_MAX_TILES = 160;
const REGION_MAX_DECODED_BYTES = 200_000_000;
const CONTEXT_MAX_BYTES = 250_000;
const SPRITES_MAX_BYTES = 150_000;

/** Fichiers importés par un module généré de ce dossier, en chemins absolus. */
function requiredFiles(module: string): string[] {
  const source = readFileSync(join(__dirname, module), 'utf8');
  return [...source.matchAll(/require\('([^']+)'\)/g)].map((match) =>
    resolve(__dirname, match[1]!),
  );
}

const totalBytes = (files: readonly string[]) =>
  files.reduce((sum, file) => sum + statSync(file).size, 0);

function webpDimensions(file: string): [width: number, height: number] {
  const data = readFileSync(file);
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') {
    const offset = 20;
    switch (data.toString('ascii', 12, 16)) {
      case 'VP8 ':
        if (data.length >= offset + 10 && data.readUIntLE(offset + 3, 3) === 0x2a019d) {
          return [data.readUInt16LE(offset + 6) & 0x3fff, data.readUInt16LE(offset + 8) & 0x3fff];
        }
        break;
      case 'VP8L':
        if (data.length >= offset + 5 && data[offset] === 0x2f) {
          const size = data.readUInt32LE(offset + 1);
          return [(size & 0x3fff) + 1, ((size >>> 14) & 0x3fff) + 1];
        }
        break;
      case 'VP8X':
        if (data.length >= offset + 10) {
          return [data.readUIntLE(offset + 4, 3) + 1, data.readUIntLE(offset + 7, 3) + 1];
        }
        break;
    }
  }
  throw new Error(`En-tête WebP invalide : ${file}`);
}

describe.each(Object.entries(PRERENDERED_MAPS))('carte pré-rendue %s', (regionId, tiles) => {
  const files = requiredFiles(`${regionId}.generated.ts`);
  const contextFiles = tiles?.context ? requiredFiles(`${regionId}.context.generated.ts`) : [];
  const allFiles = [...files, ...contextFiles];

  it('importe ses tuiles, sa sous-couche et ses tronçons, et rien d’autre', () => {
    expect(files).toHaveLength(tiles!.tiles.length + 1 + tiles!.doneSegments.length);
    expect(files.filter((file) => !existsSync(file))).toEqual([]);
  });

  it('ne laisse aucune image de la région sans usage', () => {
    const folder = dirname(files[0]!);
    expect(basename(folder)).toBe(regionId);
    const images = readdirSync(folder).filter(
      (name) => name.endsWith('.webp') && name !== 'nuage.webp',
    );
    expect(images.filter((name) => !allFiles.includes(join(folder, name)))).toEqual([]);
  });

  it(`tient en ${REGION_MAX_TILES} tuiles et ${REGION_MAX_BYTES / 1e6} Mo`, () => {
    expect(tiles!.tiles.length).toBeLessThanOrEqual(REGION_MAX_TILES);
    expect(totalBytes(files)).toBeLessThanOrEqual(REGION_MAX_BYTES);
  });

  it(`limite le terrain de contexte à ${CONTEXT_MAX_BYTES / 1000} ko`, () => {
    expect(contextFiles).toHaveLength(1);
    expect(contextFiles.filter((file) => !existsSync(file))).toEqual([]);
    expect(totalBytes(contextFiles)).toBeLessThanOrEqual(CONTEXT_MAX_BYTES);
  });

  it(`tient en ${REGION_MAX_DECODED_BYTES / 1e6} Mo décodés, contexte compris`, () => {
    const decodedBytes = allFiles.reduce((sum, file) => {
      const [width, height] = webpDimensions(file);
      return sum + width * height * 4;
    }, 0);
    expect(decodedBytes).toBeLessThanOrEqual(REGION_MAX_DECODED_BYTES);
  });
});

describe('sprites des points de niveau', () => {
  const files = requiredFiles('sprites.generated.ts');

  it('importe un fichier existant par sprite, et aucune image du dossier n’est sans usage', () => {
    // Toutes les clés sont des sprites, sauf l'échelle (ppm).
    expect(files).toHaveLength(Object.keys(nodeSprites).length - 1);
    expect(files.filter((file) => !existsSync(file))).toEqual([]);
    const folder = dirname(files[0]!);
    const images = readdirSync(folder).filter(
      (name) => name.endsWith('.webp') && name !== 'nuage.webp',
    );
    expect(images.filter((name) => !files.includes(join(folder, name)))).toEqual([]);
  });

  it(`tiennent en ${SPRITES_MAX_BYTES / 1000} ko`, () => {
    expect(totalBytes(files)).toBeLessThanOrEqual(SPRITES_MAX_BYTES);
  });
});

describe('sprite de transition du nuage', () => {
  const file = resolve(__dirname, '../../../../assets/explorer/sprites/nuage.webp');

  it('existe et reste sous 30 ko', () => {
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThanOrEqual(30_000);
  });
});
