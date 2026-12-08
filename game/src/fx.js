// Floodlight Cup v2 — the feel layer: particles, floating popups, screen
// shake and slow-mo hitstop. This module owns its own PRNG (seeded from the
// match seed XORed with a constant), so visual effects never consume the
// simulation's randomness and ?seed=N stays bit-identical at any frame rate.

import { createRandom } from './random.js';

export function createFx(seed) {
  const random = createRandom((seed ^ 0x9e3779b9) >>> 0);
  const particles = [];
  const popups = [];
  let trauma = 0;
  let slowmoUntil = 0;
  let slowmoScale = 1;
  let now = 0;

  function burst(x, y, count, colours, speed, life, size, gravity) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - speed * 0.25,
        life: life * (0.6 + random() * 0.7),
        age: 0,
        size: size * (0.6 + random() * 0.8),
        colour: colours[Math.floor(random() * colours.length)],
        gravity: gravity ?? 300,
      });
    }
  }

  return {
    /** Advance particles and popups by real seconds. */
    step(dt, time) {
      now = time;
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const p = popups[i];
        p.age += dt;
        if (p.age >= p.life) popups.splice(i, 1);
      }
      trauma = Math.max(0, trauma - dt * 1.8);
      if (now > slowmoUntil) slowmoScale = 1;
    },
    addTrauma(amount) {
      trauma = Math.min(1, trauma + amount);
    },
    shakeOffset() {
      if (trauma <= 0) return { x: 0, y: 0 };
      const s = trauma * trauma * 11;
      return {
        x: (random() * 2 - 1) * s,
        y: (random() * 2 - 1) * s,
      };
    },
    /** 0.32x bullet-time for `seconds` of real time. */
    hitstop(seconds) {
      slowmoUntil = now + seconds;
      slowmoScale = 0.32;
    },
    timeScale() {
      return now <= slowmoUntil ? slowmoScale : 1;
    },
    popup(text, x, y, colour) {
      popups.push({ text, x, y, colour: colour || '#ffd166', age: 0, life: 1.1 });
    },
    confetti(x, y, colours) {
      burst(x, y, 55, colours, 260, 1.4, 5, 420);
    },
    sparks(x, y, colour) {
      burst(x, y, 10, [colour, '#ffffff'], 180, 0.5, 3, 60);
    },
    turfPuff(x, y) {
      burst(x, y, 7, ['#2e8b47', '#3aa655', '#ffffff'], 90, 0.6, 4, 120);
    },
    get particles() {
      return particles;
    },
    get popups() {
      return popups;
    },
  };
}
