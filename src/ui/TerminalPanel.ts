/**
 * The Ledger terminal: query by name / ledger number, list results, print an extract slip onto the desk.
 * Every query is logged (and Oske reads the log).
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import { PAL } from './palette';
import { TextInput } from './widgets';
import { services } from '../app/services';
import type { Shift } from '../sim/shift/shift';
import type { LedgerRecord } from '../sim/population/types';
import { formatOfficial } from '../sim/calendar/calendar';
import { districtName, recordValue } from '../sim/cases/analyze';
import type { Doc } from '../sim/cases/types';

const LEDGER_NO = /^[A-Z]{2} \d{4}-\d{4}$/;

export class TerminalPanel {
  readonly container: Phaser.GameObjects.Container;
  private nameIn: TextInput;
  private noIn: TextInput;
  private results: Phaser.GameObjects.Container;
  private status: Phaser.GameObjects.Text;

  constructor(
    private scene: BaseScene,
    private shift: Shift,
    private opts: { onPrint: (doc: Doc) => void; onClose: () => void; prefill?: { name?: string; ledgerNo?: string }; disabled?: string | null; suggestions?: string[] },
  ) {
    const c = scene.add.container(0, 0).setDepth(3000);
    const shade = scene.add.rectangle(0, 0, 640, 360, 0x000000, 0.45).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => this.close());
    const g = scene.add.graphics();
    g.fillStyle(PAL.paperShadow, 1).fillRect(96, 40, 448, 280);
    g.fillStyle(PAL.steelDark, 1).fillRect(104, 48, 432, 264);
    g.fillStyle(PAL.terminalBg, 1).fillRect(110, 54, 420, 252);
    for (let y = 54; y < 306; y += 2) g.fillStyle(0x000000, 0.18).fillRect(110, y, 420, 1);
    const block = scene.add.zone(96, 40, 448, 280).setOrigin(0, 0).setInteractive();
    c.add([shade, g, block]);
    const title = scene.txt(118, 58, 'CIVIC LEDGER — OSTREL TERMINAL 4', { face: 'terminal', size: 10, color: PAL.terminalGreen });
    c.add(title);
    c.add(scene.txt(118, 76, 'NAME', { face: 'terminal', size: 9, color: PAL.terminalGreen }));
    c.add(scene.txt(300, 76, 'LEDGER NO.', { face: 'terminal', size: 9, color: PAL.terminalGreen }));
    this.nameIn = new TextInput(scene, 150, 74, 140, { placeholder: 'e.g. Marrow', maxLength: 32 });
    this.noIn = new TextInput(scene, 360, 74, 100, { placeholder: 'OS 0000-0000', maxLength: 14, uppercase: true });
    this.nameIn.onFocus = () => this.noIn.blur();
    this.noIn.onFocus = () => this.nameIn.blur();
    this.nameIn.onSubmit = () => this.search();
    this.noIn.onSubmit = () => this.search();
    c.add([this.nameIn.container, this.noIn.container]);
    const go = scene.button(468, 74, 'SEARCH', () => this.search(), { w: 56, h: 14, size: 8, face: 'terminal', bg: PAL.terminalBg, bgHover: 0x1a2a18, border: PAL.terminalGreen, textColor: PAL.terminalGreen });
    const close = scene.button(514, 56, 'X', () => this.close(), { w: 14, h: 12, size: 8, face: 'terminal', bg: PAL.terminalBg, bgHover: 0x1a2a18, border: PAL.terminalGreen, textColor: PAL.terminalGreen });
    c.add([go.container, close.container]);
    // One click for what is already on the papers: the names and numbers on this case (no copying out).
    const quick = (opts.suggestions ?? []).slice(0, 6);
    if (quick.length && !opts.disabled) {
      c.add(scene.txt(118, 92, 'ON THE PAPERS:', { face: 'terminal', size: 8, color: 0x6a9a5a }));
      let qx = 186;
      for (const v of quick) {
        const isNo = LEDGER_NO.test(v);
        const chip = scene.txt(qx, 92, v, { face: 'terminal', size: 8, color: PAL.terminalGreen });
        if (qx + chip.width > 524) {
          chip.destroy();
          break;
        }
        const hl = scene.add.rectangle(qx - 2, 91, chip.width + 4, 10, PAL.terminalGreen, 0.1).setOrigin(0, 0).setStrokeStyle(1, PAL.terminalGreen, 0.5);
        chip.setInteractive({ useHandCursor: true });
        chip.on('pointerover', () => hl.setFillStyle(PAL.terminalGreen, 0.25));
        chip.on('pointerout', () => hl.setFillStyle(PAL.terminalGreen, 0.1));
        chip.on('pointerup', () => {
          this.nameIn.set(isNo ? '' : v);
          this.noIn.set(isNo ? v : '');
          this.search();
        });
        c.add([hl, chip]);
        qx += chip.width + 8;
      }
    }
    this.status = scene.txt(118, 292, '', { face: 'terminal', size: 9, color: PAL.terminalGreen });
    c.add(this.status);
    this.results = scene.add.container(0, 0);
    c.add(this.results);
    this.container = c;
    if (opts.disabled) {
      this.status.setText(opts.disabled);
      this.nameIn.container.setVisible(false);
      this.noIn.container.setVisible(false);
      go.container.setVisible(false);
      return;
    }
    if (opts.prefill?.ledgerNo) this.noIn.set(opts.prefill.ledgerNo);
    if (opts.prefill?.name) this.nameIn.set(opts.prefill.name);
    if (opts.prefill?.ledgerNo || opts.prefill?.name) this.search();
    else this.nameIn.focus();
    this.status.setText(quick.length ? 'TYPE A NAME OR NUMBER, OR CHOOSE ONE FROM THE PAPERS. QUERIES ARE LOGGED.' : 'ENTER A NAME OR A LEDGER NUMBER. QUERIES ARE LOGGED.');
  }

  private search(): void {
    const name = this.nameIn.value.trim();
    const no = this.noIn.value.trim();
    if (!name && !no) {
      this.status.setText('NOTHING TO SEARCH FOR.');
      return;
    }
    services.audio.sfx('sfx.terminal_key', { volume: 0.6 });
    const res = this.shift.query({ name: name || undefined, ledgerNo: no || undefined });
    this.results.removeAll(true);
    const s = this.scene;
    if (!res.records.length) {
      this.status.setText('NO RECORD.');
      return;
    }
    this.status.setText(`${res.records.length}${res.truncated ? '+' : ''} RECORD(S). SELECT ONE TO PRINT AN EXTRACT.`);
    res.records.slice(0, 8).forEach((r: LedgerRecord, i) => {
      const y = 108 + i * 22;
      const line = `${r.surname.toUpperCase()}, ${r.given}`.padEnd(26).slice(0, 26) + ` ${r.ledgerNo}  b.${formatOfficial(r.birth)}`;
      // The same district the printed extract will show (the Ledger files 380-boundary streets under Hallow Junction).
      // A death of the Quieting reads as what the Closing Act calls it: a closed number.
      const closed = r.status === 'dead' && r.qclass;
      const died = r.deathDate ? ` ${formatOfficial(r.deathDate)}` : '';
      const line2 = `   ${recordValue(r, 'district') ?? districtName(r.district)} · ${closed ? `CLOSED${died} · CLASS Q` : `${r.status === 'alive' ? 'LIVING' : 'DECEASED'}${r.qclass ? ' · CLASS Q' : ''}`}`;
      const t1 = s.txt(118, y, line, { face: 'terminal', size: 9, color: PAL.terminalGreen });
      const t2 = s.txt(118, y + 9, line2, { face: 'terminal', size: 8, color: r.qclass ? PAL.lamp : 0x6a9a5a });
      const zone = s.add.zone(114, y - 1, 412, 20).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      const hl = s.add.rectangle(114, y - 1, 412, 20, PAL.terminalGreen, 0).setOrigin(0, 0);
      zone.on('pointerover', () => hl.setFillStyle(PAL.terminalGreen, 0.12));
      zone.on('pointerout', () => hl.setFillStyle(PAL.terminalGreen, 0));
      zone.on('pointerup', () => this.print(r));
      this.results.add([hl, t1, t2, zone]);
    });
  }

  private print(r: LedgerRecord): void {
    const doc = this.shift.print(r.key);
    if (!doc) return;
    services.audio.sfx('sfx.terminal_print', { volume: 0.7 });
    this.opts.onPrint(doc);
    this.close();
  }

  close(): void {
    this.nameIn.destroy();
    this.noIn.destroy();
    this.container.destroy();
    this.opts.onClose();
  }
}
