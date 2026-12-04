// ASTRAL HARVEST — make.fun entry program (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, three.js vendored
// under game/vendor/, no network request while playing). This program hands
// the entry in: it copies game/ and screenshots/ from beside this file to
// /output and writes /output/dossier.json, the summary the judge reads, with
// the vendored make.fun library (vendor/makefun-game.ts, unchanged from kit).
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Deterministic: the same repository contents always produce byte-identical
// /output (same files copied, dossier built from those same bytes).

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (competition.yaml gate): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with
  // the cap it is over, and exit 1. The grader keeps a run's output from you,
  // so a local run is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each,
 * where buildDossier itself stops at the first: a cap (`dossier cap:`) with the
 * path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app.
 * It reads only directory listings and each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };
  const walk = (path: string, shown: string, depth: number): { files: number; bytes: number } => {
    let files = 0;
    let bytes = 0;
    for (const entry of listing(path, shown)) {
      const child = join(path, entry.name);
      const childShown = `${shown}/${entry.name}`;
      if (entry.isDirectory()) {
        files += 1;
        const sub = walk(child, childShown, depth + 1);
        files += sub.files;
        bytes += sub.bytes;
      } else if (entry.isFile()) {
        files += 1;
        try {
          bytes += lstatSync(child).size;
        } catch {
          found.push(`dossier: ${childShown} cannot be read`);
        }
        if (new TextEncoder().encode(childShown).length > (cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES)) {
          found.push(`dossier cap: ${childShown} path over ${n(cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES)} bytes`);
        }
      } else {
        found.push(`dossier: ${childShown} is not a plain file or directory`);
      }
    }
    return { files, bytes };
  };

  const gameDir = join(dir, root);
  if (!isDirectory(gameDir)) {
    found.push(`dossier: ${root}/ is missing`);
  } else {
    const totals = walk(gameDir, root, 0);
    const maxFiles = cap('max_files');
    if (maxFiles !== undefined && totals.files > maxFiles) {
      found.push(`dossier cap: ${root}/ has ${n(totals.files)} files, over ${n(maxFiles)}`);
    }
    const maxBytes = cap('max_bytes');
    if (maxBytes !== undefined && totals.bytes > maxBytes) {
      found.push(`dossier cap: ${root}/ is ${n(totals.bytes)} bytes, over ${n(maxBytes)}`);
    }
    const indexPath = join(gameDir, 'index.html');
    try {
      const size = lstatSync(indexPath).size;
      if (size > INDEX_HTML_MAX_BYTES) {
        found.push(`dossier cap: game/index.html is ${n(size)} bytes, over ${n(INDEX_HTML_MAX_BYTES)}`);
      }
    } catch {
      found.push('dossier: game/index.html is missing');
    }
  }

  const shotsDir = join(dir, 'screenshots');
  if (isDirectory(shotsDir)) {
    const shots = listing(shotsDir, 'screenshots').filter((e) => e.isFile() && !e.name.startsWith('.'));
    const maxShots = caps.screenshots?.max ?? DOSSIER_MAX_IMAGES;
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${shots.length} images, over ${maxShots}`);
    }
    const maxShotBytes = caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES;
    for (const shot of shots) {
      try {
        const size = lstatSync(join(shotsDir, shot.name)).size;
        if (size > maxShotBytes) {
          found.push(`dossier cap: screenshots/${shot.name} is ${n(size)} bytes, over ${n(maxShotBytes)}`);
        }
      } catch {
        found.push(`dossier: screenshots/${shot.name} cannot be read`);
      }
    }
  }
  return found;
}

function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: DossierError): string {
  const lines = dossierRefusals(dir, root, caps);
  lines.unshift(`dossier: ${err.message}`);
  return lines.join('\n');
}
