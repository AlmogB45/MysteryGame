/**
 * Evening in the flat: the budget, the biscuit tin, the post, (later) the Private Ledger, the archive,
 * the collection book — and sleep, which pays the night and moves to the next morning.
 */
import { RoomScene } from './RoomScene';
import { Coach } from '../ui/Coach';
import { offerSurprise } from '../ui/SurpriseCard';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { openLetters } from '../ui/reading';
import { EXTRAS, nightCosts, coalPrice, type NightReport } from '../sim/economy/night';
import { TUNING } from '../sim/tuning';
import { formatLong } from '../sim/calendar/calendar';
import type { BudgetChoice } from '../sim/state';
import { toast } from '../ui/widgets';
import { actMusic } from '../audio/audio';
import { broadcastTonight, deliverLetter, dreamTonight, pendingMemory } from '../sim/story/innerLife';
import { openJournal, openLetterDesk, playDream, playMemory } from '../ui/innerLife';

export class EveningScene extends RoomScene {
  private coach!: Coach;
  private budgetSeen = false;
  private sunday = false;

  constructor() {
    super('Evening');
  }

  create(data: { sunday?: boolean } = {}): void {
    this.setupRoom();
    const sim = this.sim;
    this.sunday = !!data.sunday || sim.planFor().rest;
    sim.state.phase = 'evening';
    this.budgetSeen = false;
    this.add.image(0, 0, 'bg.home_night').setOrigin(0, 0);
    this.setupRoomUI();

    this.coach = new Coach(this);
    this.coach.anchor('budget', 284, 178, 104, 22);
    this.coach.anchor('tin', 384, 166, 52, 28);
    this.coach.anchor('sleep', 0, 274, 142, 86);
    this.time.delayedCall(1400, () => this.coach.offer('evening.home'));
    this.hotspot(286, 182, 100, 16, 'The household book (budget)', () => this.openBudget());
    this.hotspot(386, 170, 48, 22, 'The biscuit tin (her letters)', () => openLetters(this, 'tin'));
    if (sim.state.collections.some((c) => c.startsWith('mail:'))) this.hotspot(566, 238, 60, 26, 'The post', () => openLetters(this, 'post'));
    this.ledgerUp = false;
    this.showLedger();
    if (sim.hasTool('archive')) this.hotspot(560, 118, 70, 128, 'Go back to the Customs House (the archive)', () => this.goto('Archive', undefined, 600));
    if (sim.hasTool('collection'))
      this.hotspot(520, 100, 90, 10, 'The collection book', () => {
        this.scene.launch('Collection', { from: 'Evening' });
        this.scene.pause();
      });
    this.hotspot(56, 46, 118, 130, 'Out to the corner kiosk (the Murmur)', () => {
      this.scene.launch('Murmur', { from: 'Evening', minute: 1200 });
      this.scene.pause();
    });
    this.hotspot(0, 276, 140, 84, 'Sleep', () => this.sleep());
    this.hotspot(236, 176, 44, 22, 'The journal', () => openJournal(this));
    this.hotspot(440, 176, 44, 18, 'Write to her', () => openLetterDesk(this));
    this.hotspot(526, 66, 70, 32, 'The wireless (the seven o\u2019clock news)', () => this.broadcast());
    // Act V: one letter can go up the hill.
    const courier = sim.state.allies.includes('fisk') ? 'fisk' : sim.state.allies.includes('pim') ? 'pim' : null;
    if (sim.act >= 5 && sim.day <= 35 && courier && !sim.state.flags.letterDelivered && sim.state.unsent.some((u) => !u.delivered))
      this.hotspot(386, 196, 48, 14, courier === 'fisk' ? 'A letter for Fisk\u2019s cart' : 'A letter for Pim to send up', () => {
        if (deliverLetter(sim, courier)) {
          services.audio.sfx('sfx.paper', { volume: 0.6 });
          this.setCaption(courier === 'fisk' ? 'Fisk puts it inside his cap. "Four bells," he says. "She\u2019ll have it by breakfast."' : 'Pim folds it into a seed packet. "They check the capsules," he says. "They don\u2019t check the seeds."');
        }
      });

    services.audio.ambience('ambience.canal_night', { fadeMs: 1500 });
    services.audio.music(actMusic(sim.act), { fadeMs: 3000 });
    this.fadeIn(800);
    this.setCaption(`${formatLong(this.sim.today)}. Evening. ${this.sunday ? 'A whole day of his own.' : ''}`);
    // Never once he has gone to bed: a card with choices used to open over the night and the dream, and the
    // day moved on with it unanswered.
    this.data.set('sleeping', false);
    if (sim.day <= 35) offerSurprise(this, sim, 'evening', 2600, () => this.coach.active || !!this.dialogue || !!this.modal || !!this.data.get('sleeping'));
    const beats = (sim.planFor().script?.evening ?? []).filter((id) => !sim.state.flags[`seen:${id}`]);
    for (const b of beats) sim.setFlag(`seen:${b}`);
    // Her hand came up the tube and he never matched it at the desk: at home, beside her letters, he
    // does. (Matched at the desk the moment is better earned; nobody is allowed to miss it.)
    if (sim.state.flags.seedReqArrived && !sim.state.flags.knowsSpouseHand && !sim.state.flags['seen:hand.spouse.home']) {
      sim.setFlag('seen:hand.spouse.home');
      beats.unshift('hand.spouse.home');
    }
    const gate = sim.actGateCheck();
    if (gate?.assisted.length) beats.push(`assist.act${gate.act}`);
    const playable = beats.filter((b) => services.content.dialogues.has(b));
    const memory = pendingMemory(sim, 'evening');
    const remember = (then?: () => void) => (memory ? this.time.delayedCall(800, () => playMemory(this, memory, then)) : then?.());
    // Tonight's scenes can bring the board home (day 10): hang it once they are over.
    // "Then he began, very carefully, to plan": every evening of Act V opens on the plan (after any
    // scene and memory), so none of the few evenings there are can be slept through by accident.
    const planNow = sim.act >= 5 && sim.day <= 35 ? () => this.time.delayedCall(600, () => this.openPlan()) : undefined;
    if (playable.length)
      this.time.delayedCall(900, () =>
        this.runDialogues(playable, () => {
          this.showLedger();
          remember(planNow);
        }),
      );
    else if (memory) this.time.delayedCall(2000, () => remember(planNow));
    else if (planNow) this.time.delayedCall(1600, planNow);
  }

  private ledgerUp = false;

  /** The cork board by the window (the Private Ledger; in Act V, the plan), once he has one. */
  private showLedger(): void {
    const sim = this.sim;
    const plan = sim.act >= 5 && sim.day <= 35;
    if (this.ledgerUp || (!plan && !sim.hasTool('pinboard'))) return;
    this.ledgerUp = true;
    this.drawCorkBoard(plan);
    if (plan) this.hotspot(238, 40, 96, 74, 'The plan', () => this.openPlan());
    else this.hotspot(238, 40, 96, 74, 'The Private Ledger (cork board)', () => this.goto('Pinboard', undefined, 400));
  }

  private openPlan(): void {
    this.scene.launch('Plan', { from: 'Evening' });
    this.scene.pause();
  }

  private drawCorkBoard(plan: boolean): void {
    const g = this.add.graphics().setDepth(2);
    const x = 242,
      y = 44,
      w = 88,
      h = 66;
    g.fillStyle(0x000000, 0.25).fillRect(x + 2, y + 2, w, h);
    g.fillStyle(PAL.corkDark, 1).fillRect(x - 3, y - 3, w + 6, h + 6);
    g.fillStyle(PAL.cork, 1).fillRect(x, y, w, h);
    for (let i = 0; i < 70; i++) g.fillStyle(PAL.corkDark, 0.5).fillRect(x + ((i * 37) % w), y + ((i * 23) % h), 1, 1);
    const cards: [number, number][] = plan ? [[8, 8], [34, 6], [60, 10], [14, 36], [46, 34]] : [[10, 10], [44, 8], [26, 36]];
    for (const [cx, cy] of cards) {
      g.fillStyle(PAL.paperLight, 1).fillRect(x + cx, y + cy, 20, 14);
      g.fillStyle(PAL.inkFaded, 0.6).fillRect(x + cx + 3, y + cy + 5, 13, 1).fillRect(x + cx + 3, y + cy + 8, 10, 1);
      g.fillStyle(PAL.stampRed, 1).fillCircle(x + cx + 10, y + cy + 1, 1.5);
    }
    g.lineStyle(1, PAL.stampRed, 0.8);
    for (let i = 1; i < cards.length; i++) g.lineBetween(x + cards[i - 1]![0] + 10, y + cards[i - 1]![1] + 1, x + cards[i]![0] + 10, y + cards[i]![1] + 1);
  }

  // ------------------------------------------------------------------ budget

  /** `then`: what to do once it's settled (from Sleep: go to bed, without a second click). */
  openBudget(then?: () => void): void {
    const sim = this.sim;
    const b: BudgetChoice = { ...sim.state.budget, extras: [...sim.state.budget.extras] };
    const m = this.modalPanel(150, 40, 340, 270, 0xe8dcc0);
    const c = m.container;
    c.add(this.txt(166, 50, 'HOUSEHOLD BOOK', { face: 'label', size: 7, color: PAL.stampRed }));
    c.add(this.txt(166, 62, `Purse: ${sim.state.meters.money} cr`, { face: 'hand', size: 9, color: PAL.inkBlue }));
    const rowsLayer = this.add.container(0, 0);
    c.add(rowsLayer);
    const render = () => {
      rowsLayer.removeAll(true);
      let y = 84;
      const row = (label: string, cost: number, on: boolean | null, toggle?: () => void, note?: string) => {
        const t = this.txt(170, y, label, { face: 'hand', size: 8, color: PAL.ink });
        const ct = this.txt(400, y, `${cost} cr`, { face: 'hand', size: 8, color: on === false ? PAL.inkFaded : PAL.ink, align: 'right' }).setOrigin(1, 0);
        rowsLayer.add([t, ct]);
        if (on !== null && toggle) {
          const btn = this.button(412, y, on ? '✓ yes' : '— no', () => {
            toggle();
            render();
          }, { w: 46, h: 13, size: 7, bg: on ? 0xd8e0c8 : PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
          rowsLayer.add(btn.container);
        }
        if (note) {
          const n = this.txt(176, y + 11, note, { face: 'ui', size: 6, color: PAL.inkFaded });
          rowsLayer.add(n);
          y += 8;
        }
        y += 18;
      };
      row('Rent (Mr Gorse)', TUNING.costs.rent, null);
      row('Coal', coalPrice(sim.state), b.coal, () => (b.coal = !b.coal), b.coal ? undefined : 'A cold flat. Health suffers; sleep is poor.');
      row('Rations', TUNING.costs.rations, b.rations, () => (b.rations = !b.rations), b.rations ? undefined : 'Bread and tea. Health suffers.');
      row('Medicine (linctus)', TUNING.costs.medicine, b.medicine, () => (b.medicine = !b.medicine), sim.state.meters.health < 60 ? 'The cough is worse.' : undefined);
      for (const x of EXTRAS) {
        if (x.if && !sim.test(x.if)) continue;
        const on = b.extras.includes(x.id);
        row(sim.text(x.label), x.cost, on, () => {
          if (on) b.extras = b.extras.filter((e) => e !== x.id);
          else b.extras.push(x.id);
        });
      }
      const total = Object.values(nightCosts(sim.state, b)).reduce((s, v) => s + v, 0);
      const after = sim.state.meters.money - total;
      const tt = this.txt(170, 266, `Tonight: ${total} cr   ·   Purse after: ${after} cr`, { face: 'hand', size: 9, color: after < 0 ? PAL.stampRed : PAL.inkBlue });
      rowsLayer.add(tt);
    };
    render();
    const ok = this.button(380, 286, 'Done', () => {
      sim.state.budget = b;
      this.budgetSeen = true;
      m.close();
      then?.();
    }, { w: 60, h: 16, size: 8 });
    c.add(ok.container);
    services.audio.sfx('sfx.page_turn', { volume: 0.5 });
  }

  private broadcast(): void {
    const lines = broadcastTonight(this.sim);
    services.audio.radio('music.radio_dance', { fadeMs: 400 });
    const all = lines.length ? lines : ['Static. Then Music for the Evening, very faint.'];
    let i = 0;
    const next = () => {
      this.setCaption(all[i] ?? '');
      i++;
      if (i < all.length) this.time.delayedCall(4200, next);
      else this.time.delayedCall(6000, () => services.audio.stop('radio', 2500));
    };
    next();
  }

  // ------------------------------------------------------------------ sleep

  private sleep(): void {
    if (!this.budgetSeen) {
      this.openBudget(() => this.sleep());
      toast(this, 'Settle the household book first.', 'info', 30);
      return;
    }
    this.data.set('sleeping', true);
    const report = this.sim.sleep();
    this.showNight(report);
  }

  private showNight(r: NightReport): void {
    services.audio.stop('music', 2000);
    const c = this.add.container(0, 0).setDepth(3000);
    c.add(this.add.rectangle(0, 0, 640, 360, 0x000000, 0).setOrigin(0, 0).setInteractive());
    const black = this.add.rectangle(0, 0, 640, 360, 0x000000, 1).setOrigin(0, 0).setAlpha(0);
    c.add(black);
    this.tweens.add({ targets: black, alpha: 1, duration: 1200 });
    const lines = [
      ...Object.entries(r.costs).map(([k, v]) => `${k.replace(/\./g, ' ')}: ${v} cr`),
      `— ${r.total} cr`,
      '',
      ...r.notes,
    ];
    const t = this.txt(320, 120, lines.join('\n'), { face: 'type', size: 8, color: PAL.paperShadow, align: 'center', wrap: 420, lineSpacing: 3 }).setOrigin(0.5, 0).setAlpha(0).setDepth(3001);
    this.tweens.add({ targets: t, alpha: 1, delay: 1300, duration: 900 });
    // The night's dream (if any) once the book is settled; then morning.
    const dream = r.gameOver ? null : dreamTonight(this.sim);
    this.time.delayedCall(2600, () => {
      const btn = this.button(280, 300, r.gameOver ? '…' : 'Sleep', () => {
        if (r.gameOver) this.goto('GameOver', { reason: r.gameOver }, 800);
        else if (dream) {
          btn.container.destroy();
          this.tweens.add({ targets: t, alpha: 0, duration: 600 });
          playDream(this, dream, 3003, () => this.goto('Home', undefined, 1200));
        } else this.goto('Home', undefined, 1200);
      }, { w: 80, h: 18, size: 9, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
      btn.container.setDepth(3002);
    });
  }

  // ------------------------------------------------------------------ test hooks
  testJournal(): void {
    openJournal(this);
  }
  testLetter(): void {
    openLetterDesk(this);
  }
  testMemory(id: string): void {
    const m = services.content.memories.find((x) => x.id === id);
    if (m) playMemory(this, m);
  }
  testDream(id: string): void {
    const d = services.content.dreams.find((x) => x.id === id);
    if (!d) return;
    this.add.rectangle(0, 0, 640, 360, 0, 1).setOrigin(0, 0).setDepth(3000);
    playDream(this, d, 3003, () => undefined);
  }
  testBroadcast(): string[] {
    this.broadcast();
    return broadcastTonight(this.sim);
  }
}
