/**
 * The Murmur kiosk: a public message board on a green screen. Front page, search, profiles,
 * tombstones for removed posts, and "copy into notebook" (pin).
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { Coach } from '../ui/Coach';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { TextInput, toast } from '../ui/widgets';
import { TOMBSTONE, type FeedEntry } from '../sim/feed/feed';
import { dayToDate, formatClock, formatOfficial } from '../sim/calendar/calendar';
import { districtName } from '../sim/cases/analyze';
import type { Game } from '../sim/game';

const X0 = 38,
  Y0 = 74,
  W = 564,
  H = 238;

export class MurmurScene extends BaseScene {
  private coach!: Coach;
  private sim!: Game;
  private from = '';
  private now = 450;
  private entries: FeedEntry[] = [];
  private list!: Phaser.GameObjects.Container;
  private maskG!: Phaser.GameObjects.Graphics;
  private scrollY = 0;
  private contentH = 0;
  private search!: TextInput;
  private title!: Phaser.GameObjects.Text;
  private mode: { kind: 'front' } | { kind: 'search'; q: string } | { kind: 'profile'; handle: string } = { kind: 'front' };

  constructor() {
    super('Murmur');
  }

  create(data: { from: string; minute?: number }): void {
    this.setupScene();
    this.scene.bringToTop();
    this.from = data.from;
    this.now = data.minute ?? (data.from === 'Evening' ? 1200 : 450);
    this.sim = services.session as Game;

    this.coach = new Coach(this);
    this.time.delayedCall(900, () => this.coach.offer('murmur.kiosk'));
    this.add.image(0, 0, 'bg.kiosk').setOrigin(0, 0);
    // The maker's plate, engraved.
    this.txt(320, 8, 'PUBLIC MESSAGE KIOSK · No. 14', { face: 'label', size: 4.5, color: 0x4a3418, align: 'center' }).setOrigin(0.5);
    services.audio.sfx('sfx.kiosk_beep', { ui: true });
    this.txt(40, 30, 'THE MURMUR', { face: 'terminal', size: 13, color: PAL.terminalGreen });
    this.txt(136, 34, `· KIOSK 14 · COALGATE · ${formatOfficial(dayToDate(this.sim.day))} ${formatClock(this.now)}`, { face: 'terminal', size: 9, color: 0x6a9a5a });
    const close = this.button(572, 30, 'X', () => this.close(), { w: 26, h: 14, size: 9, face: 'terminal', bg: PAL.terminalBg, bgHover: 0x1a2a18, border: PAL.terminalGreen, textColor: PAL.terminalGreen });
    close.container.setDepth(10);
    this.search = new TextInput(this, 40, 50, 300, { placeholder: '@handle  #tag  in:district  day:5  words', maxLength: 48 });
    this.search.onSubmit = (v) => this.doSearch(v);
    this.button(346, 50, 'SEARCH', () => this.doSearch(this.search.value), { w: 60, h: 14, size: 8, face: 'terminal', bg: PAL.terminalBg, bgHover: 0x1a2a18, border: PAL.terminalGreen, textColor: PAL.terminalGreen });
    this.button(412, 50, 'FRONT PAGE', () => this.show({ kind: 'front' }), { w: 80, h: 14, size: 8, face: 'terminal', bg: PAL.terminalBg, bgHover: 0x1a2a18, border: PAL.terminalGreen, textColor: PAL.terminalGreen });
    this.title = this.txt(498, 52, '', { face: 'terminal', size: 8, color: 0x6a9a5a });
    this.list = this.add.container(0, 0);
    this.maskG = this.make.graphics({}).fillRect(X0, Y0, W, H);
    this.list.setMask(this.maskG.createGeometryMask());
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.scrollBy(dy * 0.4));
    this.touchScroll((p) => p.worldX >= X0 && p.worldX < X0 + W && p.worldY >= Y0 && p.worldY < Y0 + H, (dy) => this.scrollBy(dy));
    this.input.keyboard?.on('keydown-UP', () => this.scrollBy(-24));
    this.input.keyboard?.on('keydown-DOWN', () => this.scrollBy(24));
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.mode.kind !== 'front') this.show({ kind: 'front' });
      else this.close();
    });
    const fresh = this.sim.murmur.refreshDeletions(this.sim.day);
    this.show({ kind: 'front' });
    if (fresh.length) toast(this, `${fresh.length} post${fresh.length > 1 ? 's' : ''} removed since you last looked.`, 'info', 330);
  }

  private doSearch(q: string): void {
    services.audio.sfx('sfx.kiosk_beep', { ui: true, volume: 0.5 });
    if (!q.trim()) return this.show({ kind: 'front' });
    this.show({ kind: 'search', q });
  }

  private show(mode: MurmurScene['mode']): void {
    this.mode = mode;
    const m = this.sim.murmur;
    if (mode.kind === 'front') {
      this.entries = m.feed(this.sim.day, this.now);
      this.title.setText(`FRONT PAGE · ${this.entries.length}`);
    } else if (mode.kind === 'search') {
      this.entries = m.search(mode.q, this.sim.day, this.now);
      this.title.setText(`FOUND ${this.entries.length}`);
    } else {
      const prof = m.profile(mode.handle, this.sim.day, this.now);
      this.entries = prof.entries;
      this.title.setText(`@${mode.handle}`);
      // Looking someone up is itself noticed if they are being watched.
      if (prof.entries.some((e) => e.post.delete?.onViewAuthor)) this.sim.adjust('scrutiny', 1, 'looked up a watched author');
    }
    this.scrollY = 0;
    this.render();
  }

  private render(): void {
    this.list.removeAll(true);
    let y = Y0 + 4;
    if (this.mode.kind === 'profile') {
      const prof = this.sim.murmur.profile(this.mode.handle, this.sim.day, this.now);
      const head = this.txt(X0 + 4, y, `@${prof.handle} · ${districtName(prof.district)} · ${prof.entries.length} post(s) this week`, { face: 'terminal', size: 10, color: PAL.lamp });
      this.list.add(head);
      y += 18;
    }
    if (!this.entries.length) {
      this.list.add(this.txt(X0 + 4, y, 'NOTHING.', { face: 'terminal', size: 10, color: 0x6a9a5a }));
    }
    for (const e of this.entries) y = this.renderEntry(e, y) + 8;
    this.contentH = y - Y0;
    this.list.y = -this.scrollY;
    this.cull();
  }

  /** Hide (and so disable) entries scrolled out of the screen so they can't be clicked through the mask. */
  private cull(): void {
    for (const ch of this.list.list as unknown as (Phaser.GameObjects.Components.Visible & Phaser.GameObjects.Components.Transform)[]) {
      const wy = ch.y + this.list.y;
      ch.setVisible(wy > Y0 - 6 && wy < Y0 + H - 6);
    }
  }

  private renderEntry(e: FeedEntry, y: number): number {
    const p = e.post;
    const meta = `@${p.handle} · ${districtName(p.district)} · ${formatOfficial(dayToDate(p.day))} ${formatClock(p.time)}`;
    const head = this.txt(X0 + 4, y, meta, { face: 'terminal', size: 9, color: e.deleted ? 0x4a6a44 : 0x8aba7a });
    this.list.add(head);
    head.setInteractive({ useHandCursor: true }).on('pointerup', () => !this.touchScrolled && this.show({ kind: 'profile', handle: p.handle }));
    const recovered = this.sim.state.feed.recovered.includes(p.id);
    const shownText = e.deleted && !recovered ? `▒▒▒▒▒▒ ${TOMBSTONE}${e.deletedOn ? ` (${formatOfficial(dayToDate(e.deletedOn))})` : ''}` : p.text;
    const body = this.txt(X0 + 12, y + 11, shownText, { face: 'terminal', size: 10, color: e.deleted && !recovered ? 0x4a6a44 : PAL.terminalGreen, wrap: W - 110, lineSpacing: 0 });
    this.list.add(body);
    const tags = p.tags.filter((t) => t !== p.district).map((t) => `#${t}`).join(' ');
    let bottom = y + 11 + body.height;
    if (tags && !(e.deleted && !recovered)) {
      const tg = this.txt(X0 + 12, bottom + 1, tags, { face: 'terminal', size: 8, color: 0x5a8a4a });
      tg.setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if (this.touchScrolled) return;
        this.search.set(`#${p.tags.find((t) => t !== p.district) ?? ''}`);
        this.doSearch(this.search.value);
      });
      this.list.add(tg);
      bottom += 10;
    }
    if (!(e.deleted && !recovered)) {
      const pinned = this.sim.state.notebook.some((n) => n.id === `post:${p.id}`);
      const pin = this.button(X0 + W - 92, y + 10, pinned ? 'COPIED' : 'COPY DOWN', () => {
        const item = this.sim.pinPost(p.id);
        services.audio.sfx('sfx.pin', { volume: 0.6 });
        if (item) toast(this, 'Copied into your notebook.', 'good', 330);
        this.render();
      }, { w: 84, h: 13, size: 7, face: 'terminal', bg: PAL.terminalBg, bgHover: 0x1a2a18, border: 0x4a7a3a, textColor: PAL.terminalGreen, disabled: pinned });
      this.list.add(pin.container);
      // Reading teaches clues.
      this.sim.readPost(p.id);
    }
    const sep = this.add.rectangle(X0 + 4, bottom + 4, W - 8, 1, 0x2a4a24).setOrigin(0, 0);
    this.list.add(sep);
    return bottom + 4;
  }

  private scrollBy(dy: number): void {
    const max = Math.max(0, this.contentH - H + 8);
    this.scrollY = Phaser.Math.Clamp(this.scrollY + dy, 0, max);
    this.list.y = -this.scrollY;
    this.cull();
  }

  private close(): void {
    services.audio.sfx('sfx.kiosk_beep', { ui: true, volume: 0.4 });
    this.search.destroy();
    this.scene.stop();
    if (this.scene.isPaused(this.from)) this.scene.resume(this.from);
  }

  /** Test hooks */
  testSearch(q: string): number {
    this.search.set(q);
    this.doSearch(q);
    return this.entries.length;
  }
  testProfile(handle: string): void {
    this.show({ kind: 'profile', handle });
  }
}
