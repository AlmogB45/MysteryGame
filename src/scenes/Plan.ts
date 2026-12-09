/**
 * Act V: the plan, pinned where the cork board's evidence used to be. Routes (paper, cart, the loud way),
 * allies and what they need, the Heron stamp, the leak. Launched over the evening flat.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { Coach } from '../ui/Coach';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { toast } from '../ui/widgets';
import { fit as fitBox } from '../ui/DocumentView';

/** Fit a text into a box (see DocumentView.fit), and hand it back. */
function fit(t: Phaser.GameObjects.Text, w: number, h: number): Phaser.GameObjects.Text {
  fitBox(t, w, h);
  return t;
}
import type { Game } from '../sim/game';
import { allyStatus, bookCart, evidence, heronStampOptions, leak, recruit, takeHeronStamp, ASSEMBLY_DAY, type AllyId } from '../sim/act5/act5';
import { TUNING } from '../sim/tuning';

export class PlanScene extends BaseScene {
  private coach!: Coach;
  private sim!: Game;
  private from = '';
  private layer!: Phaser.GameObjects.Container;
  private picker: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Plan');
  }

  create(data: { from: string }): void {
    this.setupScene();
    this.scene.bringToTop();
    this.from = data.from;
    this.sim = services.session as Game;

    this.coach = new Coach(this);
    this.time.delayedCall(600, () => this.coach.offer('plan.intro'));
    this.add.image(0, 0, 'bg.pinboard').setOrigin(0, 0).setInteractive();
    this.layer = this.add.container(0, 0);
    this.input.keyboard?.on('keydown-ESC', () => (this.picker ? this.closePicker() : this.close()));
    this.render();
  }

  private actionsLeft(): number {
    const max = this.sim.planFor().rest ? 3 : 2;
    return max - Number(this.sim.state.flags[`actions:${this.sim.day}`] ?? 0);
  }

  private spend(): boolean {
    if (this.actionsLeft() <= 0) {
      toast(this, 'It is late. There is no more of this evening.', 'bad', 300);
      return false;
    }
    this.sim.state.flags[`actions:${this.sim.day}`] = Number(this.sim.state.flags[`actions:${this.sim.day}`] ?? 0) + 1;
    return true;
  }

  private card(x: number, y: number, w: number, h: number, title: string): void {
    const g = this.add.graphics();
    g.fillStyle(0xf0e8d4, 1).fillRect(x, y, w, h);
    g.lineStyle(1, PAL.paperShadow, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    this.layer.add(g);
    this.layer.add(this.add.image(x + w / 2, y + 1, 'ui.pin'));
    this.layer.add(this.txt(x + 6, y + 5, title, { face: 'label', size: 6, color: PAL.stampRed }));
  }

  private small(x: number, y: number, label: string, fn: () => void, disabled = false, w = 120): void {
    const b = this.button(x, y, label, fn, { w, h: 13, size: 6.5, disabled });
    this.layer.add(b.container);
  }

  private render(): void {
    this.layer.removeAll(true);
    const sim = this.sim;
    const s = sim.state;
    this.layer.add(this.txt(24, 18, `THE PLAN · ${this.actionsLeft()} thing(s) left to do tonight`, { face: 'label', size: 7, color: PAL.paperLight }));
    // ---- Paper
    this.card(24, 36, 190, 130, 'THE PAPER WAY');
    const f = s.act5.forgery;
    // Each card's words fit above its buttons (at a larger text setting they ran into them).
    this.layer.add(fit(this.txt(30, 50, `Heron stamp: ${s.act5.heronStamp ? 'in the drawer of his desk' : 'not yet'}\nReclassification (H-2) and transfer: ${f ? 'typed, sent up in the misrouted tray' : 'not yet'}`, { face: 'hand', size: 7, color: PAL.inkBlue, wrap: 178 }), 178, 40));
    let y = 92;
    if (!s.act5.heronStamp)
      for (const o of heronStampOptions(sim)) {
        this.small(30, y, `${o.label}${o.cost ? ` (${o.cost} cr)` : ''}`, () => {
          if (!this.spend()) return;
          if (takeHeronStamp(sim, o.id as 'drawer' | 'fisk')) toast(this, 'The heron, and its green pad, wrapped in a handkerchief.', 'good', 300);
          this.render();
        }, !o.available, 178);
        y += 16;
      }
    this.small(30, 146, f ? 'Type it again' : 'Sit at the typewriter (the office, after hours)', () => {
      if (!this.spend()) return;
      this.scene.stop(this.from);
      this.scene.stop();
      this.scene.start('Forgery', {});
    }, !sim.hasTool('typewriter'), 178);
    // ---- Cart
    this.card(24, 172, 190, 74, 'THE CART');
    this.layer.add(fit(this.txt(30, 186, s.act5.cart ? `${s.act5.cart.crate}, cart 3, Monday at four bells. Paid.` : 'Fisk drives cart 3 up the Rise Road at four. On the morning after the Address there is one warden and a long crate.', { face: 'hand', size: 7, color: PAL.inkBlue, wrap: 178 }), 178, 40));
    this.small(30, 228, `Book the long crate (${TUNING.costs.cartBribe} cr to the warden)`, () => {
      if (!this.spend()) return;
      if (bookCart(sim)) toast(this, 'Fisk nods once. "Four. Don’t be late."', 'good', 300);
      this.render();
    }, !!s.act5.cart || !s.allies.includes('fisk'), 178);
    // ---- Exposure
    this.card(24, 252, 190, 70, 'THE LOUD WAY');
    this.layer.add(fit(this.txt(30, 266, s.act5.leak ? (s.act5.leak.deleted ? 'Posted, and gone within the hour.' : `Posted on ${s.act5.leak.day === ASSEMBLY_DAY ? 'Address night' : 'the Murmur'}. Still up.`) : `Put the evidence on the Murmur. On Address night (Sunday) only one moderator is watching.`, { face: 'hand', size: 7, color: PAL.inkBlue, wrap: 178 }), 178, 36));
    this.small(30, 304, 'Go to the kiosk with the evidence…', () => this.openLeak(), !!s.act5.leak?.posted, 178);
    // ---- Allies
    this.card(226, 36, 390, 286, 'WHO MIGHT HELP');
    allyStatus(sim).forEach((a, i) => {
      const ay = 54 + i * 44;
      this.layer.add(this.txt(234, ay, a.name, { face: 'type', size: 7.5, color: PAL.ink }));
      this.layer.add(fit(this.txt(234, ay + 11, a.recruited ? `With you. ${a.helps}` : `${a.needs}`, { face: 'hand', size: 6.5, color: a.recruited ? PAL.stampGreen : PAL.inkSoft, wrap: 270 }), 270, 31));
      if (!a.recruited)
        this.small(510, ay, a.ready ? 'Go and see them' : 'Not yet', () => {
          if (!this.spend()) return;
          if (recruit(sim, a.id as AllyId)) {
            services.audio.sfx('sfx.confirm', { volume: 0.5 });
            if (services.content.dialogues.has(`ally.${a.id}`)) {
              this.scene.pause();
              this.scene.launch('PlanDialogue', { id: `ally.${a.id}` });
            }
          }
          this.render();
        }, !a.ready, 96);
    });
    this.small(536, 330, 'Back', () => this.close(), false, 80);
  }

  private openLeak(): void {
    const sim = this.sim;
    const ev = evidence(sim).sort((a, b) => b.weight - a.weight);
    const chosen = new Set<string>(ev.slice(0, 6).map((e) => e.item.id));
    const c = this.add.container(0, 0).setDepth(2000);
    c.add(this.add.rectangle(0, 0, 640, 360, 0x000000, 0.6).setOrigin(0, 0).setInteractive());
    c.add(this.add.image(0, 0, 'bg.kiosk').setOrigin(0, 0));
    c.add(this.txt(40, 30, 'THE MURMUR — choose what to post', { face: 'terminal', size: 12, color: PAL.terminalGreen }));
    if (sim.day !== ASSEMBLY_DAY && !sim.state.allies.includes('quill')) c.add(this.txt(40, 46, 'The Moderation Desk is fully staffed tonight. Whatever you post will be gone in an hour.', { face: 'terminal', size: 9, color: PAL.lamp }));
    const list = this.add.container(0, 0);
    c.add(list);
    const render = () => {
      list.removeAll(true);
      ev.slice(0, 14).forEach((e, i) => {
        const on = chosen.has(e.item.id);
        const t = this.txt(44, 64 + i * 17, `${on ? '[x]' : '[ ]'} ${sim.text(e.item.title)}  ${'*'.repeat(e.weight)}`, { face: 'terminal', size: 9, color: on ? PAL.terminalGreen : 0x5a8a4a });
        t.setInteractive({ useHandCursor: true }).on('pointerup', () => {
          if (on) chosen.delete(e.item.id);
          else chosen.add(e.item.id);
          render();
        });
        list.add(t);
      });
      if (!ev.length) list.add(this.txt(44, 70, 'Your notebook is empty. You have nothing to show them.', { face: 'terminal', size: 9, color: PAL.lamp }));
    };
    render();
    const post = this.button(400, 312, 'POST IT', () => {
      if (!this.spend()) return;
      const r = leak(sim, [...chosen]);
      c.destroy();
      this.picker = null;
      services.audio.sfx('sfx.kiosk_beep', { volume: 0.7 });
      toast(this, r.deleted ? 'Removed for public calm — S.Q. Within the hour.' : 'Posted. It stays up. The kiosk on Coalgate fills with people reading.', r.deleted ? 'bad' : 'good', 300);
      this.render();
    }, { w: 90, h: 16, size: 8, face: 'terminal', bg: PAL.terminalBg, bgHover: 0x1a2a18, border: PAL.terminalGreen, textColor: PAL.terminalGreen });
    const cancel = this.button(500, 312, 'NOT YET', () => this.closePicker(), { w: 90, h: 16, size: 8, face: 'terminal', bg: PAL.terminalBg, bgHover: 0x1a2a18, border: PAL.terminalGreen, textColor: PAL.terminalGreen });
    c.add([post.container, cancel.container]);
    this.picker = c;
  }

  private closePicker(): void {
    this.picker?.destroy();
    this.picker = null;
  }

  private close(): void {
    this.scene.stop();
    if (this.scene.isPaused(this.from)) this.scene.resume(this.from);
  }
}

/** A dialogue shown over the plan (ally visits). */
export class PlanDialogueScene extends BaseScene {
  constructor() {
    super('PlanDialogue');
  }
  create(data: { id: string }): void {
    this.setupScene();
    this.scene.bringToTop();
    this.add.rectangle(0, 0, 640, 360, 0x000000, 0.5).setOrigin(0, 0);
    import('../ui/DialogueBox').then(({ playDialogue }) =>
      playDialogue(this, data.id).then(() => {
        this.scene.stop();
        this.scene.resume('Plan');
      }),
    );
  }
}
