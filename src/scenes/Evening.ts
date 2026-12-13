/**
 * Evening in the flat: the cork board (the day's notes, pieced together), the biscuit tin, the post, the
 * archive, the collection book — and sleep. The household runs itself (Round 8): the purse pays rent,
 * bread and coal at night; what money still decides is asked as a plain yes or no when the story asks.
 */
import { RoomScene } from './RoomScene';
import { Coach } from '../ui/Coach';
import { offerSurprise } from '../ui/SurpriseCard';
import { offerThought } from '../ui/errands';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { openLetters } from '../ui/reading';
import { extraOnOffer, type NightReport } from '../sim/economy/night';
import { formatLong } from '../sim/calendar/calendar';
import { toast } from '../ui/widgets';
import { actMusic } from '../audio/audio';
import { broadcastTonight, deliverLetter, dreamTonight, pendingMemory } from '../sim/story/innerLife';
import { openJournal, openLetterDesk, playDream, playMemory } from '../ui/innerLife';
import { nightAvailable } from '../sim/night/night';

export class EveningScene extends RoomScene {
  private coach!: Coach;
  private sunday = false;
  /** Sleep pressed once with the day's notes still unread: the second press means it. */
  private sleepAsked = false;

  constructor() {
    super('Evening');
  }

  create(data: { sunday?: boolean } = {}): void {
    this.setupRoom();
    const sim = this.sim;
    this.sunday = !!data.sunday || sim.planFor().rest;
    sim.state.phase = 'evening';
    this.sleepAsked = false;
    this.add.image(0, 0, 'bg.home_night').setOrigin(0, 0);
    this.setupRoomUI();

    this.coach = new Coach(this);
    this.coach.anchor('budget', 284, 178, 104, 22);
    this.coach.anchor('board', 236, 38, 100, 78);
    this.coach.anchor('tin', 384, 166, 52, 28);
    this.coach.anchor('sleep', 0, 274, 142, 86);
    this.time.delayedCall(1400, () => this.coach.offer('evening.home'));
    this.hotspot(286, 182, 100, 16, 'The household book', () => this.household());
    this.hotspot(386, 170, 48, 22, 'The biscuit tin (her letters)', () => openLetters(this, 'tin'));
    if (sim.state.collections.some((c) => c.startsWith('mail:'))) this.hotspot(566, 238, 60, 26, 'The post', () => openLetters(this, 'post'));
    this.ledgerUp = false;
    this.showLedger();
    // From the night Pim is tubed, the Customs House after hours (Round 9): the building, the porter, the
    // rooms and their locks. Once a night; after that (or before), the archive as it always was.
    if (sim.hasTool('archive') || nightAvailable(sim))
      this.hotspot(560, 118, 70, 128, nightAvailable(sim) ? 'Go back to the Customs House (after hours)' : 'Go back to the Customs House (the archive)', () => (nightAvailable(sim) ? this.goto('AfterHours', undefined, 700) : this.goto('Archive', undefined, 600)));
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
    if (sim.day <= 35) offerThought(this, 'evening', () => this.coach.active || !!this.dialogue || !!this.modal || !!this.data.get('sleeping') || !!this.data.get('surprise') || !!this.data.get('remembering'), 3600);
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
    // Otherwise the evening opens on the board: the day's notes pinned up, something to work out.
    const planNow = sim.act >= 5 && sim.day <= 35 ? () => this.time.delayedCall(600, () => this.openPlan()) : undefined;
    const then = () => this.askExtra(() => (planNow ? planNow() : this.toBoard()));
    if (playable.length)
      this.time.delayedCall(900, () =>
        this.runDialogues(playable, () => {
          this.showLedger();
          remember(then);
        }),
      );
    else if (memory) this.time.delayedCall(2000, () => remember(then));
    else this.time.delayedCall(3200, then);
  }

  /** New notes tonight and the board not yet looked at: go to it (once an evening). */
  private toBoard(tries = 0): void {
    const sim = this.sim;
    if (!this.scene.isActive() || !sim.hasTool('pinboard') || sim.state.flags[`pinboard:${sim.day}`] || this.data.get('sleeping')) return;
    // Not over a card, a lesson or a conversation: wait for it (a while), then go.
    if (this.coach.active || this.dialogue || this.modal || this.data.get('surprise') || this.data.get('remembering')) {
      if (tries < 40) this.time.delayedCall(700, () => this.toBoard(tries + 1));
      return;
    }
    const fresh = sim.state.notebook.filter((n) => !sim.state.pinboard.pins[n.id]).length;
    if (!fresh) return;
    this.setCaption(fresh === 1 ? 'One thing from today to pin up.' : `${fresh} things from today to pin up.`);
    this.time.delayedCall(1200, () => !this.dialogue && !this.modal && this.goto('Pinboard', undefined, 500));
  }

  /**
   * What money still decides: a neighbour's medicine, a collection, a lantern. Asked once, as a plain
   * choice, when the story first asks it (it used to be a line on the budget screen).
   */
  private askExtra(then: () => void): void {
    const sim = this.sim;
    const x = sim.day <= 35 ? extraOnOffer(sim.state, (c) => sim.test(c)) : null;
    if (!x) return then();
    sim.setFlag(`offered:${x.id}`);
    const m = this.modalPanel(170, 96, 300, 150, 0xeee4cc);
    const c = m.container;
    c.add(this.txt(184, 106, 'THE PURSE', { face: 'label', size: 6, color: PAL.stampRed }));
    c.add(this.txt(184, 120, sim.text(x.ask ?? x.label), { face: 'hand', size: 8, color: PAL.ink, wrap: 272, lineSpacing: 1 }));
    c.add(this.txt(184, 196, `In the tin: ${sim.state.meters.money} cr`, { face: 'label', size: 5.5, color: PAL.inkSoft }));
    const afford = sim.state.meters.money >= x.cost;
    const yes = this.button(184, 214, afford ? `${sim.text(x.yes ?? 'Yes')} (${x.cost} cr)` : `Not enough (${x.cost} cr)`, () => {
      if (!afford) return;
      sim.state.budget.extras.push(x.id);
      services.audio.sfx('sfx.coin', { volume: 0.6 });
      m.close();
      then();
    }, { w: 134, h: 16, size: 7, bg: afford ? 0xd8e0c8 : PAL.paper, bgHover: PAL.paperLight, border: PAL.ink, disabled: !afford });
    const no = this.button(326, 214, sim.text(x.no ?? 'No'), () => {
      m.close();
      then();
    }, { w: 130, h: 16, size: 7, bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
    c.add([yes.container, no.container]);
  }

  /** The household book: it keeps itself now. */
  private household(): void {
    const sim = this.sim;
    services.audio.sfx('sfx.page_turn', { volume: 0.5 });
    this.setCaption(`The household book keeps itself: rent, bread and coal come out of the tin at night. ${sim.state.meters.money} cr in the tin.${sim.state.meters.money < 25 ? ' It is getting light.' : ''}`);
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
    const sim = this.sim;
    const unread = sim.hasTool('pinboard') && sim.day <= 35 && sim.state.notebook.some((n) => !sim.state.pinboard.pins[n.id]);
    if (unread && !this.sleepAsked) {
      this.sleepAsked = true;
      toast(this, "Today's notes aren't on the board yet. Sleep anyway? (Click again.)", 'info', 40);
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
    const sim = this.sim;
    const certain = Object.values(sim.state.assertions).filter((a) => a.confirmed && a.confirmedDay === r.day && !a.assisted).length;
    const lines = [
      `Rent, bread${r.warm ? ' and coal' : ''}: ${r.total} cr. ${sim.state.meters.money} cr left in the tin.`,
      ...(certain ? [certain === 1 ? 'One more thing he is certain of.' : `${certain} more things he is certain of.`] : []),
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
