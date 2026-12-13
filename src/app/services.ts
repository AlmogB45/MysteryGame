/**
 * App-wide services shared by scenes: content, settings, saves, audio, the running game session.
 */
import { buildContent, type Content } from '../content/loader';
import { contentFiles } from '../content/sources';
import { loadSettings, saveSettings, type Settings } from '../settings/settings';
import { LocalStorageAdapter, SaveManager } from '../sim/save/save';
import { AudioManager } from '../audio/audio';
import { setStringTable } from '../i18n/i18n';
import { isPhone } from './viewport';
import { indexManifest, type Manifest, type ManifestEntry } from '../assets/manifest';
import type { Session } from './session';

class Services {
  content!: Content;
  settings!: Settings;
  saves!: SaveManager;
  audio = new AudioManager();
  manifest!: Map<string, ManifestEntry>;
  session: Session | null = null;
  private settingsListeners = new Set<(s: Settings) => void>();

  init(manifest: Manifest): void {
    this.content = buildContent(contentFiles());
    setStringTable(this.content.strings);
    // A phone shows the 640×360 desk about six inches wide: its text starts a size larger (A++).
    this.settings = loadSettings(isPhone() ? { textScale: 1.3 } : {});
    this.saves = new SaveManager(new LocalStorageAdapter(), (s) => this.session?.describeAct(s) ?? `Day ${s.day}`);
    this.manifest = indexManifest(manifest);
  }

  updateSettings(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    saveSettings(this.settings);
    this.audio.applySettings(this.settings);
    for (const l of this.settingsListeners) l(this.settings);
  }

  onSettings(fn: (s: Settings) => void): () => void {
    this.settingsListeners.add(fn);
    return () => this.settingsListeners.delete(fn);
  }
}

export const services = new Services();
