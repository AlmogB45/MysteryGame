/**
 * Inspection tools on the desk: magnifier, UV lamp, carbon scrubbing, handwriting comparison,
 * the map cabinet, the pneumatic tube (requests + deliveries) and "note it".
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

export type ToolMode = 'magnifier' | 'uv' | 'carbon' | 'note' | null;

export interface DeskHost extends BaseScene {
  sim: Game;
  docViewsList(): DocumentView[];
  topDocAt(x: number, y: number): DocumentView | null;
  placeReference(doc: Doc): void;
  setOverlay(o: { close(): void } | null): void;
  hasOverlay(): boolean;
  playBeat(dialogueId: string): void;
  coach: Coach;
}

const TOOL_FRAMES: Record<string, number> = { magnifier: 0, uv: 1, carbon: 2, handwriting: 3, maps: 4, typewriter: 5, note: 6, tube: 7 };

export class DeskTools {
  mode: ToolMode = null;
  private lens: Phaser.GameObjects.Image | null = null;
  private uvShade: Phaser.GameObjects.Rectangle | null = null;
  private uvGlow: Phaser.GameObjects.Image | null = null;
  private capsule: Phaser.GameObjects.Image | null = null;
  private buttons = new Map<string, Phaser.GameObjects.Image>();
  private carbonProgress = new Map<string, number>();
  private lastMinute = -1;
  private scrubbing = false;

  constructor(private host: DeskHost) {}

  build(): void {
    const h = this.host;
    const tools: [string, string, () => void][] = [
      ['magnifier', 'Magnifier (M)', () => this.toggle('magnifier')],
      ['uv', 'UV lamp (U)', () => this.toggle('uv')],
      ['carbon', 'Carbon scrub', () => this.toggle('carbon')],
      ['handwriting', 'Compare handwriting', () => this.openHands()],
      ['maps', 'Map cabinet', () => this.openMaps()],
      ['tube', 'Tube request form', () => this.openTube()],
      ['note', 'Note it into your notebook (N)', () => this.toggle('note')],
    ];
    let i = 0;
    for (const [id, label, fn] of tools) {
      const unlocked = id === 'note' ? h.sim.hasTool('notebook') || true : h.sim.hasTool(id === 'handwriting' ? 'handwriting' : id);
      if (!unlocked) continue;
      const x = 90 + (i % 2) * 30,
        y = 278 + Math.floor(i / 2) * 26;
      const img = h.add.image(x, y, 'desk.tools', TOOL_FRAMES[id]).setOrigin(0, 0).setScale(0.75).setInteractive({ useHandCursor: true });
      img.on('pointerup', (p: Phaser.Input.Pointer) => {
        p.event.stopPropagation();
        fn();
      });
      img.on('pointerover', () => img.setTint(0xffe8a0));
      img.on('pointerout', () => img.clearTint());
      img.setData('label', label);
      this.buttons.set(id, img);
      h.coach.anchor(`tool.${id}`, x - 2, y - 2, 28, 26);
      i++;
    }
    const kb = h.input.keyboard;
    const K = services.settings.keys;
    kb?.on(`keydown-${K.magnifier}`, () => this.buttons.has('magnifier') && !h.hasOverlay() && this.toggle('magnifier'));
    kb?.on(`keydown-${K.uv}`, () => this.buttons.has('uv') && !h.hasOverlay() && this.toggle('uv'));
    kb?.on(`keydown-${K.note}`, () => {
      if (h.hasOverlay()) return;
      const p = h.input.activePointer;
      const v = h.topDocAt(p.worldX, p.worldY);
      if (v) this.note(v);
      else this.toggle('note');
    });
    h.input.on('pointermove', (p: Phaser.Input.Pointer) => this.move(p));
    h.input.on('pointerdown', () => (this.scrubbing = this.mode === 'carbon'));
    h.input.on('pointerup', () => (this.scrubbing = false));
  }

  toggle(m: ToolMode): void {
    const h = this.host;
    const next = this.mode === m ? null : m;
    this.off();
    this.mode = next;
    for (const [id, b] of this.buttons) b.setAlpha(id === next ? 0.5 : 1);
    if (next === 'magnifier') {
      this.lens = h.add.image(0, 0, 'fx.lens').setDepth(8500);
      services.audio.sfx('sfx.paper', { volume: 0.3, rate: 1.6 });
    } else if (next === 'uv') {
      this.uvShade = h.add.rectangle(0, 0, 640, 360, 0x3a2068, 0.45).setOrigin(0, 0).setDepth(8400).setBlendMode(Phaser.BlendModes.MULTIPLY);
      this.uvGlow = h.add.image(0, 0, 'fx.uv_glow').setDepth(8401).setBlendMode(Phaser.BlendModes.ADD).setScale(1.5);
      for (const v of h.docViewsList()) v.showLayer('uv', true);
      services.audio.sfx('sfx.uv_hum', { volume: 0.4 });
    } else if (next === 'carbon') {
      toast(h, 'Hold the button and rub across a carbon copy.', 'info', 160);
    } else if (next === 'note') {
      toast(h, 'Click a paper to copy it into your notebook.', 'info', 160);
    }
    this.move(h.input.activePointer);
  }

  off(): void {
    const h = this.host;
    this.lens?.destroy();
    this.lens = null;
    this.uvShade?.destroy();
    this.uvShade = null;
    this.uvGlow?.destroy();
    this.uvGlow = null;
    for (const v of h.docViewsList()) {
      v.showLayer('magnifier', false);
      v.showLayer('uv', false);
    }
    this.mode = null;
    for (const b of this.buttons.values()) b.setAlpha(1);
  }

  private move(p: Phaser.Input.Pointer): void {
    const h = this.host;
    if (this.mode === 'magnifier' && this.lens) {
      this.lens.setPosition(p.worldX, p.worldY);
      const top = h.topDocAt(p.worldX, p.worldY);
      for (const v of h.docViewsList()) v.showLayer('magnifier', v === top);
    } else if (this.mode === 'uv' && this.uvGlow) {
      this.uvGlow.setPosition(p.worldX, p.worldY);
    } else if (this.mode === 'carbon' && this.scrubbing && p.isDown) {
      const v = h.topDocAt(p.worldX, p.worldY);
      if (!v?.doc.carbon) return;
      const prog = Math.min(1, (this.carbonProgress.get(v.doc.id) ?? 0) + 0.012);
      this.carbonProgress.set(v.doc.id, prog);
      v.showLayer('carbon', prog);
      if (prog >= 1 && !h.sim.state.flags[`carbon:${v.doc.id}`]) {
        h.sim.setFlag(`carbon:${v.doc.id}`);
        h.sim.learn(v.doc.entities ?? []);
        services.audio.sfx('sfx.confirm', { volume: 0.4, rate: 1.5 });
        toast(h, 'The impression comes up out of the carbon.', 'good', 160);
      }
    }
  }

  /** Called when a doc is clicked while a tool is active. Returns true if the tool used the click. */
  click(v: DocumentView): boolean {
    if (this.mode === 'note') {
      this.note(v);
      this.toggle('note');
      return true;
    }
    return this.mode === 'carbon' || this.mode === 'uv';
  }

  note(v: DocumentView): void {
    const ok = this.host.sim.noteDoc(v.doc);
    services.audio.sfx('sfx.paper', { volume: 0.5, rate: 1.3 });
    toast(this.host, ok ? 'Copied into your notebook.' : 'Already in your notebook.', ok ? 'good' : 'info', 160);
  }

  // ------------------------------------------------------------------ handwriting

  openHands(): void {
    const h = this.host;
    if (h.hasOverlay()) return;
    const sim = h.sim;
    const questioned = h.docViewsList().filter((v) => v.doc.signature?.hand);
    const refs = [...services.content.hands.values()].filter((x) => {
      if (x.id === 'spouse') return sim.state.lettersRead.some((l) => l.startsWith('wife.'));
      if (x.id === 'oske') return true;
      if (x.id === 'pim') return sim.day >= 9;
      if (x.id === 'carrow') return !!sim.state.flags.knowsCarrowHand;
      if (x.id === 'wynn') return !!sim.state.flags.metWynn;
      return x.id === 'clerk';
    });
    let qi = 0,
      ri = 0;
    const c = h.add.container(0, 0).setDepth(3000);
    const shade = h.add.rectangle(0, 0, 640, 360, 0x000000, 0.5).setOrigin(0, 0).setInteractive();
    const g = h.add.graphics();
    g.fillStyle(0xeee4cc, 1).fillRect(60, 40, 520, 280);
    g.lineStyle(1, PAL.ink, 1).strokeRect(60.5, 40.5, 519, 279);
    c.add([shade, g]);
    c.add(h.txt(72, 48, 'HANDWRITING — QUESTIONED PAPER AGAINST A KNOWN HAND', { face: 'label', size: 6, color: PAL.stampRed }));
    const body = h.add.container(0, 0);
    c.add(body);
    const close = () => {
      c.destroy();
      h.setOverlay(null);
    };
    const render = () => {
      body.removeAll(true);
      if (!questioned.length) {
        body.add(h.txt(72, 70, 'Nothing on the desk carries a signature or a hand to compare.', { face: 'hand', size: 8, color: PAL.inkSoft }));
        return;
      }
      const q = questioned[qi % questioned.length]!.doc;
      const r = refs[ri % refs.length]!;
      const qHand = services.content.hands.get(q.signature!.hand);
      body.add(h.txt(72, 64, 'QUESTIONED', { face: 'label', size: 5, color: PAL.inkSoft }));
      body.add(h.txt(72, 72, sim.text(q.noteTitle ?? q.title ?? q.type), { face: 'type', size: 6.5, color: PAL.ink, wrap: 230 }));
      body.add(h.txt(72, 92, sim.text(q.signature!.name), { face: 'hand', size: 11, color: q.ink === 'verdigris' ? PAL.verdigris : PAL.inkBlue, wrap: 230 }));
      body.add(h.txt(72, 120, (qHand?.traits ?? []).map((t) => `· ${t}`).join('\n'), { face: 'type', size: 6, color: PAL.inkSoft, wrap: 230 }));
      body.add(h.txt(330, 64, 'KNOWN HAND', { face: 'label', size: 5, color: PAL.inkSoft }));
      body.add(h.txt(330, 72, sim.text(r.name), { face: 'type', size: 6.5, color: PAL.ink, wrap: 230 }));
      body.add(h.txt(330, 92, sim.text(r.sample), { face: 'hand', size: 9, color: r.id === 'carrow' ? PAL.verdigris : PAL.inkBlue, wrap: 230 }));
      body.add(h.txt(330, 120, r.traits.map((t) => `· ${t}`).join('\n'), { face: 'type', size: 6, color: PAL.inkSoft, wrap: 230 }));
      const prev = (fn: () => void, x: number, y: number, label: string) => {
        const b = h.button(x, y, label, () => {
          fn();
          render();
        }, { w: 70, h: 12, size: 6 });
        body.add(b.container);
      };
      prev(() => (qi = (qi + 1) % questioned.length), 72, 280, 'Next paper ›');
      prev(() => (ri = (ri + 1) % refs.length), 330, 280, 'Next hand ›');
      const cmp = h.button(250, 298, 'Compare', () => {
        const res = sim.compareHands(q.signature!.hand, r.id);
        services.audio.sfx(res.same ? 'sfx.confirm' : 'sfx.paper', { volume: 0.6 });
        if (res.same) {
          const first = !sim.state.flags[`handMatch:${q.signature!.hand}`];
          sim.setFlag(`handMatch:${q.signature!.hand}:${q.id}`);
          sim.setFlag(`handMatch:${q.signature!.hand}`);
          const beat = q.beatOn !== 'arrive' && q.beat ? q.beat : `hand.${q.signature!.hand}`;
          const once = q.beat ? !sim.state.flags[`beat:${q.beat}`] : first;
          if (q.beat) sim.setFlag(`beat:${q.beat}`);
          if (once && services.content.dialogues.has(beat)) {
            this.host.time.delayedCall(600, () => {
              close();
              this.host.playBeat(beat);
            });
          }
          sim.addNote({ id: `finding:hand:${q.id}`, kind: 'finding', title: `Same hand: ${sim.text(r.name)}`, summary: `${sim.text(q.noteTitle ?? q.title ?? '')} — written by the same hand as ${sim.text(r.name)}.`, day: sim.day, entities: q.entities ?? [] });
        }
        verdict.setText(res.verdict + (res.shared.length && !res.same ? ` In common: ${res.shared.join(', ')}.` : ''));
        verdict.setColor(res.same ? '#4a6b44' : '#2a2e3a');
      }, { w: 140, h: 16, size: 8 });
      body.add(cmp.container);
      const verdict = h.txt(320, 250, '', { face: 'hand', size: 9, color: PAL.ink, align: 'center', wrap: 480 }).setOrigin(0.5, 0);
      body.add(verdict);
    };
    render();
    const x = h.button(560, 44, '✕', close, { w: 14, h: 14, size: 8 });
    c.add(x.container);
    h.setOverlay({ close });
  }

  // ------------------------------------------------------------------ maps

  openMaps(): void {
    const h = this.host;
    if (h.hasOverlay()) return;
    const panel = new MapPanel(h, { onClose: () => h.setOverlay(null) });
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
    const pending = sim.state.archive.tube.filter((t) => !t.delivered);
    c.add(h.txt(188, 196, pending.length ? `In the tubes: ${pending.length}` : 'Nothing on its way.', { face: 'type', size: 6.5, color: PAL.inkSoft }));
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

  collect(): void {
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
          reference: true,
        };
        if (doc.signature) doc.signature = { ...doc.signature, name: h.sim.text(doc.signature.name) };
        h.sim.learn(it.learn);
        h.sim.applyEffects(it.effects);
      }
      if (doc) {
        h.placeReference(doc);
        if (doc.beat && doc.beatOn === 'arrive' && !h.sim.state.flags[`beat:${doc.beat}`]) {
          h.sim.setFlag(`beat:${doc.beat}`);
          const beat = doc.beat;
          h.time.delayedCall(700, () => h.playBeat(beat));
        }
      }
    }
    services.audio.sfx('sfx.paper_slide', { volume: 0.6 });
    this.capsule?.destroy();
    this.capsule = null;
  }
}
