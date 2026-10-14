/**
 * Routing scenes with no visuals of their own:
 *  - Resume: restore a session from the save in registry('loadFile') and open its phase scene.
 *  - DevJump (dev only): build a debug session and open any scene at any day.
 */
import { BaseScene } from './BaseScene';
import { resumeFromFile, sceneForPhase, newSession } from '../app/flow';
import { services } from '../app/services';
import type { SaveFile } from '../sim/save/save';
import { defaultFamily } from '../sim/state';

export class ResumeScene extends BaseScene {
  constructor() {
    super('Resume');
  }
  create(): void {
    this.setupScene();
    const file = this.registry.get('loadFile') as SaveFile | undefined;
    this.registry.remove('loadFile');
    if (!file) {
      this.scene.start('Title', {});
      return;
    }
    const game = resumeFromFile(file);
    this.scene.start(sceneForPhase(game.state), {});
  }
}

export class DevJumpScene extends BaseScene {
  constructor() {
    super('DevJump');
  }
  create(): void {
    this.setupScene();
    const req = this.registry.get('devJump') as { scene: string; seed: string | null; day: number } | undefined;
    this.registry.remove('devJump');
    if (!req) {
      this.scene.start('Title', {});
      return;
    }
    if (!services.session || (req.seed && services.session.state.seed !== req.seed)) {
      newSession(defaultFamily(), req.seed ?? 'DEVSEED1');
    }
    const s = services.session;
    if (s) {
      s.debugJumpToDay?.(req.day || 1, req.scene);
    }
    this.scene.start(req.scene, {});
  }
}
