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
    if (sim.act >= 5 && sim.day <= 35)
      this.hotspot(196, 40, 140, 110, 'The plan', () => {
        this.scene.launch('Plan', { from: 'Evening' });
        this.scene.pause();
      });
    else if (sim.hasTool('pinboard')) this.hotspot(196, 40, 140, 110, 'The Private Ledger (cork board)', () => this.goto('Pinboard', undefined, 400));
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

    services.audio.ambience('ambience.canal_night', { fadeMs: 1500 });
    services.audio.music(actMusic(sim.act), { fadeMs: 3000 });
    this.fadeIn(800);
    this.setCaption(`${formatLong(this.sim.today)}. Evening. ${this.sunday ? 'A whole day of his own.' : ''}`);
    if (sim.day <= 35) offerSurprise(this, sim, 'evening', 2600, () => this.coach.active || !!this.dialogue || !!this.modal);
    const beats = (sim.planFor().script?.evening ?? []).filter((id) => !sim.state.flags[`seen:${id}`]);
    for (const b of beats) sim.setFlag(`seen:${b}`);
    const gate = sim.actGateCheck();
    if (gate?.assisted.length) beats.push(`assist.act${gate.act}`);
    const playable = beats.filter((b) => services.content.dialogues.has(b));
    if (playable.length) this.time.delayedCall(900, () => this.runDialogues(playable));
  }

  // ------------------------------------------------------------------ budget

  openBudget(): void {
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
    }, { w: 60, h: 16, size: 8 });
    c.add(ok.container);
    services.audio.sfx('sfx.page_turn', { volume: 0.5 });
  }

  // ------------------------------------------------------------------ sleep

  private sleep(): void {
    if (!this.budgetSeen) {
      this.openBudget();
      toast(this, 'Settle the household book first.', 'info', 30);
      return;
    }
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
    this.time.delayedCall(2600, () => {
      const btn = this.button(280, 300, r.gameOver ? '…' : 'Sleep', () => {
        if (r.gameOver) this.goto('GameOver', { reason: r.gameOver }, 800);
        else this.goto('Home', undefined, 1200);
      }, { w: 80, h: 18, size: 9, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
      btn.container.setDepth(3002);
    });
  }
}
