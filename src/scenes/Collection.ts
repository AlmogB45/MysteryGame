/**
 * The collection book: Garden songs, the post, the newspapers, photographs and maps kept so far.
 * An overlay launched from the evening flat.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import type { Game } from '../sim/game';
import { dayToDate, formatOfficial } from '../sim/calendar/calendar';

type Tab = 'songs' | 'post' | 'papers' | 'pictures';

interface Entry {
  title: string;
  sub: string;
  body: string;
  face: 'hand' | 'type' | 'news';
  image?: string;
}

export class CollectionScene extends BaseScene {
  private sim!: Game;
  private from = '';
  private tab: Tab = 'songs';
  private listLayer!: Phaser.GameObjects.Container;
  private pageLayer!: Phaser.GameObjects.Container;

  constructor() {
    super('Collection');
  }

  create(data: { from: string }): void {
    this.setupScene();
    this.scene.bringToTop();
    this.from = data.from;
    this.sim = services.session as Game;
    this.add.rectangle(0, 0, 640, 360, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    const g = this.add.graphics();
    g.fillStyle(PAL.brickDark, 1).fillRect(16, 12, 608, 336);
    g.fillStyle(0xeee4cc, 1).fillRect(24, 34, 290, 306).fillRect(326, 34, 290, 306);
    g.lineStyle(1, PAL.ink, 0.4).lineBetween(320, 34, 320, 340);
    this.txt(26, 16, 'THE COLLECTION BOOK', { face: 'label', size: 7, color: PAL.lamp });
    const tabs: [Tab, string][] = [['songs', 'Songs'], ['post', 'Post'], ['papers', 'Newspapers'], ['pictures', 'Maps & photographs']];
    tabs.forEach(([t, label], i) => {
      const b = this.button(190 + i * 92, 14, label, () => {
        this.tab = t;
        this.render();
      }, { w: 88, h: 14, size: 7 });
      b.setSelected(this.tab === t);
    });
    this.button(588, 14, '✕', () => this.close(), { w: 26, h: 14, size: 8 });
    this.listLayer = this.add.container(0, 0);
    this.pageLayer = this.add.container(0, 0);
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.render();
    services.audio.sfx('sfx.page_turn', { volume: 0.6 });
  }

  private entries(): Entry[] {
    const sim = this.sim;
    const has = (k: string) => sim.state.collections.includes(k);
    switch (this.tab) {
      case 'songs':
        return [...services.content.songs.values()]
          .filter((s) => has(`song:${s.id}`))
          .map((s) => ({ title: s.title, sub: `${s.kind} — ${sim.text(s.origin)}`, body: sim.text(s.lyrics.trim()), face: 'hand' as const }));
      case 'post':
        return [...services.content.letters.values()]
          .filter((l) => l.from !== 'spouse' && has(`mail:${l.id}`))
          .map((l) => ({ title: sim.text(l.title), sub: sim.text(l.from), body: sim.text(l.body.trim()), face: l.face === 'hand' ? ('hand' as const) : ('type' as const) }));
      case 'papers': {
        const out: Entry[] = [];
        for (const c of sim.state.collections) {
          if (!c.startsWith('paper:')) continue;
          const day = Number(c.slice(6));
          const s = services.content.days.get(day);
          const n = s?.newspaper;
          if (!n) continue;
          out.push({ title: sim.text(n.headline), sub: `${n.paper} · ${formatOfficial(dayToDate(day))}`, body: [n.sub ?? '', ...n.stories.map((x) => `— ${x}`)].map((x) => sim.text(x)).join('\n\n'), face: 'news' });
        }
        return out;
      }
      case 'pictures': {
        const out: Entry[] = [];
        for (const m of services.content.maps) {
          if (m.if && !sim.test(m.if)) continue;
          out.push({ title: `${m.title} (${m.revision})`, sub: `${m.year} A.L. — in the map cabinet at the office`, body: m.id === 'rev7' ? 'Ostrel Heights, named, with its reservoir and the hamlet of Wendel’s Rise.' : m.id === 'rev13' ? 'Upper Ostrel, on the map at last.' : 'The plateau above the Rise is white.', face: 'type' });
        }
        if (has('photo:plaque')) out.push({ title: 'A photograph from Orchard Square', sub: 'Colour. Fresh flowers.', body: sim.text('For Papa. Every year.'), face: 'hand', image: 'photo.plaque' });
        if (sim.state.flags.seedReqArrived) out.push({ title: 'A seed packet', sub: 'From the Seed Room, Orchard Square', body: 'Green and gold. The first colour in fifteen years.', face: 'hand', image: 'photo.seed_packet' });
        return out;
      }
    }
  }

  private render(): void {
    this.listLayer.removeAll(true);
    this.pageLayer.removeAll(true);
    const list = this.entries();
    if (!list.length) {
      this.listLayer.add(this.txt(36, 46, 'Nothing here yet.', { face: 'hand', size: 9, color: PAL.inkSoft }));
      return;
    }
    list.slice(0, 14).forEach((e, i) => {
      const t = this.txt(36, 44 + i * 21, `${e.title}\n${e.sub}`, { face: 'type', size: 6, color: PAL.ink, wrap: 270 });
      t.setInteractive({ useHandCursor: true }).on('pointerup', () => this.show(e));
      this.listLayer.add(t);
    });
    this.show(list[0]!);
  }

  private show(e: Entry): void {
    this.pageLayer.removeAll(true);
    this.pageLayer.add(this.txt(338, 42, e.title.toUpperCase(), { face: 'label', size: 6, color: PAL.stampRed, wrap: 266 }));
    let y = 60;
    if (e.image) {
      const img = this.add.image(338, y, e.image).setOrigin(0, 0);
      img.setScale(Math.min(1, 266 / img.width, 150 / img.height));
      this.pageLayer.add(img);
      y += img.displayHeight + 8;
    }
    const body = this.txt(338, y, e.body, { face: e.face, size: e.face === 'hand' ? 7.5 : 7, color: PAL.inkBlue, wrap: 266, lineSpacing: 1, fixedFace: e.face === 'news' });
    if (body.height > 336 - y) body.setScale(Math.max(0.65, (336 - y) / body.height));
    this.pageLayer.add(body);
  }

  private close(): void {
    this.scene.stop();
    if (this.scene.isPaused(this.from)) this.scene.resume(this.from);
  }
}
