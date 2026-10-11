/**
 * Small reusable visual effects: rain, drifting dust, lantern glows. Respect reduced motion.
 */
import Phaser from 'phaser';
import { services } from '../app/services';

export function addRain(scene: Phaser.Scene, opts: { count?: number; speed?: number; alpha?: number; depth?: number; angle?: number } = {}): Phaser.GameObjects.Particles.ParticleEmitter {
  const reduced = services.settings.reducedMotion;
  const count = Math.floor((opts.count ?? 160) * (reduced ? 0.4 : 1));
  const speed = opts.speed ?? 380;
  const emitter = scene.add.particles(0, -10, 'fx.rain', {
    x: { min: -40, max: 680 },
    lifespan: 1400,
    speedY: { min: speed * 0.9, max: speed * 1.1 },
    speedX: { min: -(opts.angle ?? 40), max: -(opts.angle ?? 40) * 0.6 },
    scaleY: { min: 1, max: 2 },
    alpha: { min: (opts.alpha ?? 0.5) * 0.5, max: opts.alpha ?? 0.5 },
    quantity: Math.max(1, Math.round(count / 60)),
    frequency: 16,
    blendMode: Phaser.BlendModes.NORMAL,
  });
  emitter.setDepth(opts.depth ?? 500);
  return emitter;
}

export function addLanterns(scene: Phaser.Scene, area: { x: number; y: number; w: number; h: number }, count = 24): Phaser.GameObjects.Image[] {
  const out: Phaser.GameObjects.Image[] = [];
  for (let i = 0; i < count; i++) {
    const img = scene.add.image(area.x + Math.random() * area.w, area.y + Math.random() * area.h, 'fx.lantern');
    img.setAlpha(0.6 + Math.random() * 0.4).setBlendMode(Phaser.BlendModes.ADD);
    if (!services.settings.reducedMotion) {
      scene.tweens.add({ targets: img, x: img.x + 40 + Math.random() * 60, duration: 12000 + Math.random() * 8000, repeat: -1, yoyo: true, ease: 'Sine.easeInOut' });
      scene.tweens.add({ targets: img, alpha: 0.4, duration: 900 + Math.random() * 900, repeat: -1, yoyo: true });
    }
    out.push(img);
  }
  return out;
}
