/**
 * Base for the "room" scenes (Home, Commute, Evening…): hotspots with hover labels, a caption line,
 * ESC pause menu, and a modal overlay slot.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { newSession } from '../app/flow';
import { defaultFamily } from '../sim/state';
import type { Game } from '../sim/game';
import { PAL } from '../ui/palette';
import { DialogueBox } from '../ui/DialogueBox';
import { isTouchDevice } from '../app/viewport';
import { addHelpButton } from '../ui/help';

export interface Hotspot {
  zone: Phaser.GameObjects.Zone;
  label: string;
  setEnabled(on: boolean): void;
  destroy(): void;
}

export abstract class RoomScene extends BaseScene {
  sim!: Game;
  protected caption!: Phaser.GameObjects.Text;
  protected captionBg!: Phaser.GameObjects.Rectangle;
  protected hoverLabel!: Phaser.GameObjects.Text;
  protected modal: { close(): void; container?: Phaser.GameObjects.Container } | null = null;
  protected dialogue: DialogueBox | null = null;
  protected hotspots: Hotspot[] = [];

  protected setupRoom(): void {
    this.setupScene();
    this.modal = null;
    this.dialogue = null;
    this.hotspots = [];
    if (!services.session) newSession(defaultFamily(), 'DEVSEED1');
    this.sim = services.session as Game;
  }

  /** Call after drawing the background so UI sits on top. */
  protected setupRoomUI(): void {
    this.captionBg = this.add.rectangle(0, 334, 640, 26, 0x000000, 0.55).setOrigin(0, 0).setDepth(900);
    this.caption = this.txt(320, 347, '', { face: 'ui', size: 8, color: PAL.paperLight, align: 'center', wrap: 600 }).setOrigin(0.5).setDepth(901);
    this.hoverLabel = this.txt(0, 0, '', { face: 'label', size: 6, color: PAL.paperLight }).setDepth(950);
    this.hoverLabel.setBackgroundColor('#000000cc').setPadding(3, 2, 3, 2).setVisible(false);
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.hoverLabel.visible) this.hoverLabel.setPosition(Math.min(p.worldX + 8, 560), Math.max(4, p.worldY - 14));
    });
    const escape = () => {
      if (this.dialogue) return;
      if (this.escapeOverlay()) return;
      if (this.modal) this.modal.close();
      else this.openPause();
    };
    this.input.keyboard?.on('keydown-ESC', escape);
    // No ESC on a phone: a small menu button in the corner does what it does.
    if (isTouchDevice()) this.button(614, 22, '☰', escape, { w: 22, h: 16, size: 9, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight }).container.setDepth(9500);
    // Round 14: a vague hint when the story has stood still (src/ui/help.ts).
    if (this.sim) addHelpButton(this, this.sim, 556, 6);
  }

  /** A scene's own overlay (not the modal slot) that ESC should close before the pause menu opens. */
  protected escapeOverlay(): boolean {
    return false;
  }

  protected setCaption(text: string): void {
    this.caption.setText(text);
    this.captionBg.setVisible(!!text);
    // One line sits in the strip; more lines raise the strip rather than run off the bottom.
    const h = Math.max(26, this.caption.height + 10);
    this.captionBg.setPosition(0, 360 - h).setSize(640, h);
    this.caption.setY(360 - h / 2);
  }

  hotspot(x: number, y: number, w: number, h: number, label: string, onClick: () => void, opts: { outline?: boolean } = {}): Hotspot {
    const zone = this.add.zone(x, y, w, h).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    const g = this.add.graphics().setDepth(800);
    let enabled = true;
    zone.on('pointerover', () => {
      if (!enabled || this.modal || this.dialogue) return;
      this.hoverLabel.setText(label).setVisible(true);
      const p = this.input.activePointer;
      this.hoverLabel.setPosition(Math.min(p.worldX + 8, 560), Math.max(4, p.worldY - 14));
      g.clear();
      if (opts.outline !== false) g.lineStyle(1, PAL.highlight, 0.6).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    });
    zone.on('pointerout', () => {
      this.hoverLabel.setVisible(false);
      g.clear();
    });
    zone.on('pointerup', () => {
      if (!enabled || this.modal || this.dialogue) return;
      this.hoverLabel.setVisible(false);
      g.clear();
      onClick();
    });
    const focusBox = this.add.container(x, y).setSize(w, h);
    const h0: Hotspot = {
      zone,
      label,
      setEnabled: (on) => {
        enabled = on;
        zone.input!.cursor = on ? 'pointer' : 'default';
      },
      destroy: () => {
        zone.destroy();
        g.destroy();
        focusBox.destroy();
        this.focusables = this.focusables.filter((f) => f.container !== focusBox);
      },
    };
    this.hotspots.push(h0);
    // Keyboard access: hotspots are also focusable buttons via TAB.
    this.focusables.push({
      container: focusBox,
      label: this.hoverLabel,
      focusable: true,
      setLabel: () => undefined,
      setDisabled: (d) => h0.setEnabled(!d),
      setSelected: () => undefined,
      activate: () => enabled && !this.modal && !this.dialogue && onClick(),
    });
    return h0;
  }

  /** Remove every hotspot (scenes that rebuild their picture). */
  protected clearHotspots(): void {
    for (const h of this.hotspots) h.destroy();
    this.hotspots = [];
    this.hoverLabel?.setVisible(false);
  }

  protected runDialogue(id: string, done?: () => void): void {
    const d = services.content.dialogues.get(id);
    if (!d) {
      done?.();
      return;
    }
    this.dialogue = new DialogueBox(this, d, {
      onDone: () => {
        this.dialogue = null;
        done?.();
      },
    });
  }

  /** Play a dialogue (for UI helpers outside the scene). */
  playDialogue(id: string, done?: () => void): void {
    this.runDialogue(id, done);
  }

  /** Play several dialogues in order. */
  protected runDialogues(ids: string[], done?: () => void): void {
    const queue = [...ids];
    const next = () => {
      const id = queue.shift();
      if (!id) return done?.();
      this.runDialogue(id, next);
    };
    next();
  }

  protected openPause(): void {
    this.scene.launch('Pause', { from: this.scene.key });
    this.scene.pause();
  }

  /** A generic modal panel with a close button; returns its container. */
  modalPanel(x: number, y: number, w: number, h: number, fill: number = PAL.paperLight): { container: Phaser.GameObjects.Container; close(): void } {
    const c = this.add.container(0, 0).setDepth(2000);
    const shade = this.add.rectangle(0, 0, 640, 360, 0x000000, 0.5).setOrigin(0, 0).setInteractive();
    const g = this.add.graphics();
    g.fillStyle(fill, 1).fillRect(x, y, w, h);
    g.lineStyle(1, PAL.ink, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    const block = this.add.zone(x, y, w, h).setOrigin(0, 0).setInteractive();
    c.add([shade, g, block]);
    const m = {
      container: c,
      close: () => {
        c.destroy();
        if (this.modal === m) this.modal = null;
      },
    };
    shade.on('pointerup', () => m.close());
    const x0 = this.txt(x + w - 10, y + 3, '✕', { size: 8, color: PAL.inkSoft }).setInteractive({ useHandCursor: true });
    x0.on('pointerup', () => m.close());
    c.add(x0);
    this.modal = m;
    return m;
  }
}
