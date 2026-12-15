/**
 * The few things on the desk besides papers and stamps (docs/DESK_REDESIGN.md §6): the lamp (plain
 * light rakes across a paper and shows figures written over and blotter impressions; later a UV bulb
 * shows watermarks and erased marks), the pocket notebook (known hands, noted papers), the drawer (the
 * map cabinet and the tube request form) and the tube basket where capsules arrive.
 */
import type { Coach } from './Coach';
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import { services } from '../app/services';
import { PAL } from './palette';
import { TextInput, toast } from './widgets';
import type { DocumentView } from './DocumentView';
import type { Doc } from '../sim/cases/types';
import type { Game } from '../sim/game';
import { MapPanel } from './MapView';
import { cardToDoc } from './FicheView';
import { docId } from '../sim/cases/docs';
import type { XRef } from '../sim/cases/crossref';

export type ToolMode = 'lamp' | 'uv' | 'loupe' | 'reagent' | null;

export interface DeskHost extends BaseScene {
  sim: Game;
  docViewsList(): DocumentView[];
  topDocAt(x: number, y: number): DocumentView | null;
  placeReference(doc: Doc): void;
  setOverlay(o: { close(): void } | null): void;
  hasOverlay(): boolean;
  playBeat(dialogueId: string): void;
  /** A thought in the margin, after a pause (game time passes; the scrap is the clerk's own). */
  nudge(id: string, text: string, linger: string | null, delayMs: number, stillDue?: () => boolean): void;
  /** In thread mode, something off the paper (a known hand) can be an end of the thread. */
  threadEnd(ref: XRef): void;
  threading(): boolean;
  coach: Coach;
  /** The paper under the lamp or the UV bulb (Round 14). */
  lightDoc(docId: string, mode: 'lamp' | 'uv' | 'loupe'): void;
  /** Round 17: an instrument taken up puts the thread and the pen down. */
  putDownHands(): void;
}

export class DeskTools {
  mode: ToolMode = null;
  private light: Phaser.GameObjects.Image | null = null;
  private uvShade: Phaser.GameObjects.Rectangle | null = null;
  private capsule: Phaser.GameObjects.Image | null = null;
  /** Round 17: the loupe's lens and what it reads; the reagent's dropper. */
  private lens: Phaser.GameObjects.Graphics | null = null;
  private readout: Phaser.GameObjects.Container | null = null;
  private readKey = '';
  private dropper: Phaser.GameObjects.Graphics | null = null;
  private carbonProgress = new Map<string, number>();
  private lastMinute = -1;

  constructor(private host: DeskHost) {}

  build(): void {
    const h = this.host;
    const kb = h.input.keyboard;
    const K = services.settings.keys;
    kb?.on(`keydown-${K.lamp}`, () => this.lampAvailable() && !h.hasOverlay() && this.cycleLamp());
    kb?.on(`keydown-${K.notebook}`, () => !h.hasOverlay() && this.openNotebook());
    kb?.on(`keydown-${K.loupe}`, () => h.sim.hasTool('loupe') && !h.hasOverlay() && this.toggle('loupe'));
    kb?.on(`keydown-${K.reagent}`, () => h.sim.hasTool('reagent') && !h.hasOverlay() && this.toggle('reagent'));
    h.input.on('pointermove', (p: Phaser.Input.Pointer) => this.move(p));
  }

  lampAvailable(): boolean {
    return this.host.sim.hasTool('magnifier') || this.host.sim.hasTool('uv') || this.host.sim.hasTool('carbon');
  }

  drawerAvailable(): boolean {
    return this.host.sim.hasTool('maps') || this.host.sim.hasTool('tube');
  }

  /** Off → plain light → UV (once the bulb is fitted) → off. */
  cycleLamp(): void {
    const next: ToolMode = this.mode === null ? 'lamp' : this.mode === 'lamp' && this.host.sim.hasTool('uv') ? 'uv' : null;
    this.set(next);
  }

  /** An instrument taken up, or put down if it was in the hand. */
  toggle(m: 'loupe' | 'reagent'): void {
    this.set(this.mode === m ? null : m);
  }

  set(m: ToolMode): void {
    const h = this.host;
    this.off();
    if (m === 'loupe' || m === 'reagent') h.putDownHands();
    this.mode = m;
    if (m === 'loupe') {
      // A watchmaker's loupe: a brass ring and a disc of glass, held over the paper.
      const g = h.add.graphics().setDepth(8500);
      g.fillStyle(0xd8e8f0, 0.12).fillCircle(0, 0, 15);
      g.lineStyle(3, PAL.brass, 1).strokeCircle(0, 0, 16);
      g.lineStyle(1, 0x6a4a1a, 1).strokeCircle(0, 0, 17.5);
      g.fillStyle(0xffffff, 0.35).fillEllipse(-6, -7, 8, 4);
      this.lens = g;
      services.audio.sfx('sfx.loupe', { volume: 0.5 });
    } else if (m === 'reagent') {
      // Stores' dropper: a glass tube, a black bulb, a bead of reagent at its tip.
      const g = h.add.graphics().setDepth(8500);
      g.fillStyle(0x000000, 0.2).fillRect(3, -24, 4, 22);
      g.fillStyle(0xc8d8e0, 0.9).fillRect(0, -22, 3, 18);
      g.fillStyle(0x8ab0c0, 0.9).fillRect(0.5, -10, 2, 6);
      g.fillStyle(0x1a1a1e, 1).fillRoundedRect(-1.5, -32, 6, 11, 2);
      g.fillStyle(0xc8d8e0, 1).fillTriangle(0, -4, 3, -4, 1.5, 0);
      g.fillStyle(0x6a9ab0, 1).fillCircle(1.5, 0.5, 1);
      this.dropper = g;
      services.audio.sfx('sfx.dropper', { volume: 0.3, rate: 1.3 });
      h.input.setDefaultCursor('none');
    }
    if (m === 'lamp') {
      this.light = h.add.image(0, 0, 'fx.lens').setDepth(8500).setAlpha(0.9);
      services.audio.sfx('sfx.match', { volume: 0.25, rate: 1.6 });
      h.coach.event('lamp');
    } else if (m === 'uv') {
      this.uvShade = h.add.rectangle(0, 0, 640, 360, 0x3a2068, 0.45).setOrigin(0, 0).setDepth(8400).setBlendMode(Phaser.BlendModes.MULTIPLY);
      this.light = h.add.image(0, 0, 'fx.uv_glow').setDepth(8401).setBlendMode(Phaser.BlendModes.ADD).setScale(1.5);
      for (const v of h.docViewsList()) v.showLayer('uv', true);
      services.audio.sfx('sfx.uv_hum', { volume: 0.4 });
    }
    this.move(h.input.activePointer);
  }

  off(): void {
    const h = this.host;
    this.light?.destroy();
    this.light = null;
    this.uvShade?.destroy();
    this.uvShade = null;
    this.lens?.destroy();
    this.lens = null;
    this.readout?.destroy();
    this.readout = null;
    this.readKey = '';
    if (this.dropper) this.host.input.setDefaultCursor('default');
    this.dropper?.destroy();
    this.dropper = null;
    for (const v of h.docViewsList()) {
      v.showLayer('magnifier', false);
      v.showLayer('uv', false);
    }
    this.mode = null;
  }

  private move(p: Phaser.Input.Pointer): void {
    const h = this.host;
    if (this.dropper) this.dropper.setPosition(Math.round(p.worldX), Math.round(p.worldY));
    if (this.lens) return this.moveLoupe(p);
    if (!this.light) return;
    this.light.setPosition(p.worldX, p.worldY);
    if (this.mode === 'uv') {
      const under = h.topDocAt(p.worldX, p.worldY);
      if (under) h.lightDoc(under.doc.id, 'uv');
      return;
    }
    if (this.mode !== 'lamp') return;
    // Raking light: figures written over show on the paper under the lamp; a blotter gives up its impression.
    const top = h.topDocAt(p.worldX, p.worldY);
    for (const v of h.docViewsList()) v.showLayer('magnifier', v === top);
    if (top) h.lightDoc(top.doc.id, 'lamp');
    if (top?.doc.carbon) {
      const prog = Math.min(1, (this.carbonProgress.get(top.doc.id) ?? 0) + 0.015);
      this.carbonProgress.set(top.doc.id, prog);
      top.showLayer('carbon', prog);
      if (prog >= 1 && !h.sim.state.flags[`carbon:${top.doc.id}`]) {
        h.sim.setFlag(`carbon:${top.doc.id}`);
        h.sim.learn(top.doc.entities ?? []);
        h.sim.noteDoc(top.doc);
        services.audio.sfx('sfx.confirm', { volume: 0.4, rate: 1.5 });
        toast(h, 'Under the lamp, the impression comes up out of the blotter.', 'good', 160);
      }
    }
    if (top?.hasLayer('magnifier') && top.doc.entities?.length) h.sim.noteDoc(top.doc);
  }

  /** The loupe over a paper: its microprint, read out large under the lens (Round 17). */
  private moveLoupe(p: Phaser.Input.Pointer): void {
    const h = this.host;
    this.lens!.setPosition(Math.round(p.worldX), Math.round(p.worldY));
    const top = h.topDocAt(p.worldX, p.worldY);
    const words = top && !top.folded ? top.microprint() : null;
    if (top && words) h.lightDoc(top.doc.id, 'loupe');
    const key = words ? `${top!.doc.id}` : '';
    if (key !== this.readKey) {
      this.readKey = key;
      this.readout?.destroy();
      this.readout = null;
      if (words) {
        const c = h.add.container(0, 0).setDepth(8501);
        const t = h.txt(0, 0, words, { face: 'label', size: 6, color: 0x2a2e3a });
        const w = Math.ceil(t.width) + 10,
          hh = Math.ceil(t.height) + 6;
        t.setPosition(-w / 2 + 5, 3);
        const g = h.add.graphics();
        g.fillStyle(0x000000, 0.3).fillRect(-w / 2 + 2, 2, w, hh);
        g.fillStyle(0xf4ecd8, 1).fillRect(-w / 2, 0, w, hh);
        g.lineStyle(1, PAL.brass, 1).strokeRect(-w / 2 + 0.5, 0.5, w - 1, hh - 1);
        c.add([g, t]);
        c.setSize(w, hh);
        this.readout = c;
      }
    }
    if (this.readout) {
      const w = this.readout.width;
      this.readout.setPosition(Math.round(Phaser.Math.Clamp(p.worldX, w / 2 + 4, 636 - w / 2)), Math.round(Math.min(p.worldY + 22, 340)));
    }
  }

  // ------------------------------------------------------------------ the pocket notebook

  /** Known hands (thread ends) and the papers copied in so far. */
  openNotebook(): void {
    const h = this.host;
    if (h.hasOverlay()) return;
    const sim = h.sim;
    const c = h.add.container(0, 0).setDepth(3000);
    const shade = h.add.rectangle(0, 0, 640, 360, 0x000000, h.threading() ? 0.25 : 0.5).setOrigin(0, 0).setInteractive();
    const g = h.add.graphics();
    g.fillStyle(0x2a2620, 1).fillRect(96, 30, 448, 300);
    g.fillStyle(0xeee4cc, 1).fillRect(102, 36, 436, 288);
    g.lineStyle(1, PAL.inkFaded, 0.3);
    for (let y = 60; y < 320; y += 12) g.lineBetween(110, y, 530, y);
    c.add([shade, g]);
    c.add(h.txt(112, 40, 'POCKET NOTEBOOK', { face: 'label', size: 6, color: PAL.stampRed }));
    const close = () => {
      c.destroy();
      h.setOverlay(null);
    };
    c.add(h.txt(112, 54, h.threading() ? 'Click a hand to tie your thread to it.' : 'Known hands — samples he carries. Click one to tie a thread to it, then click a signature.', { face: 'hand', size: 7, color: PAL.inkSoft, wrap: 410 }));
    let y = 70;
    for (const id of sim.knownHands()) {
      const hand = services.content.hands.get(id);
      if (!hand) continue;
      const row = h.add.container(112, y);
      // The name in a column of its own (a long one used to run under the sample), the sample beside it.
      const name = h.txt(0, 0, sim.text(hand.name), { face: 'type', size: 6.5, color: PAL.ink, wrap: 150 });
      const sample = h.txt(160, -2, sim.text(hand.sample).split('\n')[0] ?? '', { face: 'hand', size: 8, color: id === 'carrow' ? PAL.verdigris : PAL.inkBlue });
      if (sample.width > 255) sample.setScale(255 / sample.width);
      const rowH = Math.max(16, name.height + 4);
      const hover = h.add.rectangle(-4, -3, 424, rowH, PAL.highlight, 0).setOrigin(0, 0);
      row.add([hover, name, sample]);
      const zone = h.add.zone(-4, -3, 424, rowH).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => hover.setFillStyle(PAL.highlight, 0.18));
      zone.on('pointerout', () => hover.setFillStyle(PAL.highlight, 0));
      zone.on('pointerup', () => {
        close();
        h.threadEnd({ kind: 'hand', handId: id });
      });
      row.add(zone);
      c.add(row);
      y += rowH + 2;
    }
    y += 6;
    c.add(h.txt(112, y, 'COPIED IN', { face: 'label', size: 5, color: PAL.inkFaded }));
    y += 10;
    const notes = [...sim.state.notebook].reverse().slice(0, 12);
    if (!notes.length) c.add(h.txt(112, y, 'Nothing yet. Anything you thread, circle or hold the lamp over is copied in.', { face: 'hand', size: 7, color: PAL.inkSoft, wrap: 410 }));
    for (const n of notes) {
      c.add(h.txt(112, y, `· ${sim.text(n.title)}`, { face: 'hand', size: 7, color: PAL.inkBlue, wrap: 410 }));
      y += 11;
      if (y > 312) break;
    }
    c.add(h.button(470, 304, 'Close', close, { w: 56, h: 14, size: 7 }).container);
    h.setOverlay({ close });
    h.coach.event('notebook');
  }

  // ------------------------------------------------------------------ the drawer

  openDrawer(): void {
    const h = this.host;
    if (h.hasOverlay()) return;
    const c = h.add.container(0, 0).setDepth(3000);
    const shade = h.add.rectangle(0, 0, 640, 360, 0x000000, 0.35).setOrigin(0, 0).setInteractive();
    const g = h.add.graphics();
    g.fillStyle(PAL.woodDark, 1).fillRect(90, 210, 180, 90);
    g.fillStyle(PAL.wood, 1).fillRect(94, 214, 172, 82);
    c.add([shade, g, h.txt(100, 218, 'THE DRAWER', { face: 'label', size: 6, color: PAL.paperLight })]);
    const close = () => {
      c.destroy();
      h.setOverlay(null);
    };
    const items: [string, () => void][] = [];
    if (h.sim.hasTool('maps')) items.push(['The map cabinet key', () => this.openMaps()]);
    if (h.sim.hasTool('tube')) items.push(['Tube request forms', () => this.openTube()]);
    if (!items.length) c.add(h.txt(100, 236, 'Pencils, a dead moth, a ration card from 379.', { face: 'hand', size: 7, color: PAL.paperLight, wrap: 160 }));
    items.forEach(([label, fn], i) =>
      c.add(
        h.button(100, 234 + i * 20, label, () => {
          close();
          fn();
        }, { w: 160, h: 16, size: 7 }).container,
      ),
    );
    c.add(h.button(200, 278, 'Shut it', close, { w: 60, h: 14, size: 7 }).container);
    shade.on('pointerup', close);
    services.audio.sfx('sfx.drawer_open', { volume: 0.5 });
    h.setOverlay({ close });
  }

  /** The open map cabinet, if any (tests drive it). */
  mapPanel: MapPanel | null = null;

  openMaps(): void {
    const h = this.host;
    if (h.hasOverlay()) return;
    const panel = new MapPanel(h, {
      onClose: () => {
        this.mapPanel = null;
        h.setOverlay(null);
      },
    });
    this.mapPanel = panel;
    h.setOverlay(panel);
  }

  // ------------------------------------------------------------------ tube

  openTube(): void {
    const h = this.host;
    if (h.hasOverlay()) return;
    const sim = h.sim;
    const c = h.add.container(0, 0).setDepth(3000);
    const shade = h.add.rectangle(0, 0, 640, 360, 0x000000, 0.45).setOrigin(0, 0).setInteractive();
    const g = h.add.graphics();
    g.fillStyle(PAL.paper, 1).fillRect(180, 90, 280, 170);
    g.fillStyle(PAL.stampRed, 1).fillRect(180, 90, 280, 14);
    g.lineStyle(1, PAL.ink, 1).strokeRect(180.5, 90.5, 279, 169);
    c.add([shade, g]);
    c.add(h.txt(188, 93, 'ARCHIVE REQUEST — BY PNEUMATIC TUBE', { face: 'label', size: 6, color: PAL.paperLight }));
    c.add(h.txt(188, 112, 'Catalogue reference (e.g. G-2/0114):', { face: 'type', size: 7, color: PAL.ink }));
    const input = new TextInput(h, 188, 126, 160, { placeholder: 'G-0/0000', uppercase: true, maxLength: 14, bgColor: PAL.paperLight, borderColor: PAL.ink, caretColor: PAL.ink, face: 'type', size: 8, color: PAL.ink });
    c.add(input.container);
    input.focus();
    const status = h.txt(188, 150, '', { face: 'hand', size: 8, color: PAL.inkBlue, wrap: 260 });
    c.add(status);
    const inTubes = () => {
      const pending = sim.state.archive.tube.filter((t) => !t.delivered);
      return pending.length ? `In the tubes: ${pending.length}` : 'Nothing on its way.';
    };
    const tubesText = h.txt(188, 196, inTubes(), { face: 'type', size: 6.5, color: PAL.inkSoft });
    c.add(tubesText);
    const close = () => {
      input.destroy();
      c.destroy();
      h.setOverlay(null);
    };
    const send = () => {
      const ref = input.value.trim();
      if (!ref) return;
      const r = sim.requestTube(ref);
      if (r) {
        services.audio.sfx('sfx.tube_whoosh', { volume: 0.6, rate: 1.3 });
        status.setText(`Sent. It should come up ${r.arrives}.`);
        tubesText.setText(inTubes());
        input.set('');
      } else {
        services.audio.sfx('sfx.wrong', { volume: 0.4 });
        status.setText('The archive returns the form: no such reference, or not one you can name.');
      }
    };
    input.onSubmit = send;
    c.add(h.button(354, 126, 'Send', send, { w: 50, h: 14, size: 7 }).container);
    c.add(h.button(394, 236, 'Close', close, { w: 56, h: 14, size: 7 }).container);
    h.setOverlay({ close });
  }

  /** Check the tube basket each game minute; show a capsule when something has come up. */
  tick(clock: number): void {
    const h = this.host;
    if (clock === this.lastMinute) return;
    this.lastMinute = clock;
    const due = h.sim.archive.due(h.sim.day, clock);
    if (due.length && !this.capsule) {
      services.audio.sfx('sfx.tube_whoosh', { volume: 0.7 });
      this.capsule = h.add.image(616, 112, 'desk.capsule').setDepth(60).setInteractive({ useHandCursor: true });
      h.tweens.add({ targets: this.capsule, y: 116, duration: 220, ease: 'Bounce.easeOut' });
      this.capsule.on('pointerup', () => this.collect());
    }
  }

  /** A capsule is waiting in the basket. */
  pending(): boolean {
    return !!this.capsule;
  }

  /**
   * Take what came up the tube. `quiet`: the desk is closing — the arrival beats are returned for the
   * caller to play in order instead of being scheduled.
   */
  collect(quiet = false): string[] {
    const beats: string[] = [];
    const h = this.host;
    const due = h.sim.archive.due(h.sim.day, h.sim.shift?.clock ?? 1439);
    for (const d of due) {
      h.sim.archive.markDelivered(d.itemId);
      let doc: Doc | null = null;
      if (d.card) {
        doc = cardToDoc(d.card);
        h.sim.archive.viewCard(d.card);
      } else if (d.item) {
        const it = d.item;
        doc = {
          id: docId('ti'),
          type: it.doc.type,
          title: it.doc.title,
          roles: it.doc.roles,
          values: it.doc.values,
          body: it.doc.body ? h.sim.text(it.doc.body) : undefined,
          stamps: [],
          signature: it.doc.signature,
          ink: it.doc.ink,
          uv: it.doc.uv,
          watermark: it.doc.watermark,
          carbon: it.doc.carbon,
          entities: [...(it.doc.entities ?? []), ...it.learn],
          noteTitle: it.doc.noteTitle ?? it.title,
          image: it.doc.image,
          imageOverlay: it.doc.imageOverlay?.map((o) => ({ ...o, text: h.sim.text(o.text) })),
          beat: it.doc.beat,
          beatOn: it.doc.beatOn,
          pocket: it.doc.pocket,
          reference: true,
        };
        if (doc.signature) doc.signature = { ...doc.signature, name: h.sim.text(doc.signature.name) };
        h.sim.learn(it.learn);
        h.sim.applyEffects(it.effects);
      }
      if (doc) {
        h.placeReference(doc);
        h.sim.noteDoc(doc);
        if (doc.beat && doc.beatOn === 'arrive' && !h.sim.state.flags[`beat:${doc.beat}`]) {
          h.sim.setFlag(`beat:${doc.beat}`);
          const beat = doc.beat;
          if (quiet) beats.push(beat);
          else h.time.delayedCall(700, () => h.playBeat(beat));
        }
        // Her hand, on a form from nowhere. He notices before the player has to; then, if nothing comes
        // of it, he remembers where he has seen it. The finding itself stays the player's.
        if (doc.signature?.hand === 'spouse' && !h.sim.state.flags.knowsSpouseHand && !quiet) {
          const unmatched = () => !h.sim.state.flags.knowsSpouseHand;
          h.nudge('nudge.sevens', 'Crossed sevens. On a form from nowhere.', 'He has seen sevens crossed like that before. Not in any office.', 2400, unmatched);
          h.nudge('nudge.tin', 'The letters in the biscuit tin. The samples in his notebook. He knows whose sevens these are.', null, 60000, unmatched);
        }
      }
    }
    services.audio.sfx('sfx.paper_slide', { volume: 0.6 });
    this.capsule?.destroy();
    this.capsule = null;
    return beats;
  }
}
