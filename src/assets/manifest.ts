/**
 * Asset manifest types + runtime resolution. The manifest (assets/manifest.json) is the single
 * registry of art/audio; code refers to assets by key only. See docs/ART_AUDIO.md.
 */
export type AssetKind = 'image' | 'spritesheet' | 'audio';
export type AudioCategory = 'music' | 'ambience' | 'sfx' | 'ui' | 'radio';

export interface ManifestEntry {
  key: string;
  kind: AssetKind;
  /** Path relative to assets/placeholder/ or assets/final/. */
  file: string;
  width?: number;
  height?: number;
  frameWidth?: number;
  frameHeight?: number;
  audio?: { category: AudioCategory; loop: boolean };
  status: 'placeholder' | 'final';
  /** When final, the final file's own path (audio may change extension). Defaults to `file`. */
  finalFile?: string;
  notes: string;
}

export interface Manifest {
  version: 1;
  entries: ManifestEntry[];
}

/** URL (relative to the served asset root) for an entry, honouring placeholder/final status. */
export function assetUrl(e: ManifestEntry): string {
  return e.status === 'final' ? `final/${e.finalFile ?? e.file}` : `placeholder/${e.file}`;
}

export function indexManifest(m: Manifest): Map<string, ManifestEntry> {
  return new Map(m.entries.map((e) => [e.key, e]));
}
