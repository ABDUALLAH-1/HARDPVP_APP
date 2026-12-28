import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  LatheGeometry,
  LoadingManager,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  sRGBEncoding,
} from 'three';
import { PART_NAMES, loadGun, type PartName } from './gun.ts';
import { DROP, END, HOLD, SIXTEENTH, bar } from './times.ts';

type Point = readonly [number, number, number];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - (1 - clamp(x)) ** 3;
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
/** Faster and faster, until it hits. */
const slam = (x: number) => clamp(x) ** 3;
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const between = (a: Point, b: Point, u: number): Point => [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)];

const ROUNDS = ['round1', 'round2', 'round3'] as const;
/** How far each part is from its place when the gun is in pieces. */
const APART: Record<PartName, Point> = {
  frame: [0, 0, 0],
  trigger: [-1.5, -3.6, 0],
  controls: [0, 0, 0],
  gripA: [0.5, -1, 5.5],
  gripB: [0.5, -1, -5.5],
  barrel: [-2.5, 3.4, 0],
  spring: [-6, -1.6, 0],
  slide: [0, 6.6, 0],
  hammer: [3.6, 3, 0],
  mag: [-1, -8, 0],
  round1: [-7, -6.2, 0],
  round2: [-7, -8.6, 0],
  round3: [-7, -11, 0],
};
/** Every moment a part lands: when, how hard, and where. */
const LANDINGS: readonly (readonly [number, number, Point])[] = [
  [bar(2, 3), 0.5, [1.5, -2.4, 0]],
  [bar(2, 8), 0.6, [2, -1, 1.6]],
  [bar(4), 0.9, [-5, 1.3, 0.6]],
  [bar(4, 6), 0.6, [-8, -0.6, 0.6]],
  [bar(6), 1, [3, 1, 1.4]],
  [bar(6, 3), 1, [-9, 1, 1.2]],
  [bar(6, 8), 0.7, [8.5, 0, 0.6]],
  [bar(7, 8), 1.1, [7, -5, 1.6]],
  [bar(8, 8), 0.45, [6, -1.6, 0]],
  [bar(9), 0.45, [6, -1.6, 0]],
  [bar(9, 6), 0.5, [6, -1.6, 0]],
  [bar(11, 8), 1.5, [7, -10.6, 0]],
  [bar(12), 1, [3, 1, 1.4]],
  [bar(14), 0.7, [3, 1, 1.4]],
];
const SPARKS = 70;
/** Which way each spark flies, and how fast. */
const SPARK_WAYS: Point[] = Array.from({ length: SPARKS }, (_, i) => {
  const angle = i * 2.399;
  const y = 1 - (2 * (i + 0.5)) / SPARKS;
  const ring = Math.sqrt(1 - y * y);
  const speed = 6 + (((i * 7919) % 97) / 97) * 20;
  return [Math.cos(angle) * ring * speed, y * speed + 4, Math.sin(angle) * ring * speed];
});

export interface Film {
  size: (width: number, height: number) => void;
  /** Fewer pixels, for a computer that cannot keep up. */
  ease: () => void;
  /** `at` is the time in the music, `wall` never jumps back, and `calm` leaves out jolts and the bright flash. */
  draw: (at: number, wall: number, calm: boolean) => void;
  end: () => void;
}

/** The gun in its shots, cut to the music, and at the end the shot at the player. Fails without WebGL. */
export async function makeFilm(canvas: HTMLCanvasElement, pixels: number): Promise<Film> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let sharp = Math.min(devicePixelRatio, pixels);
  let width = 1;
  let height = 1;
  renderer.outputEncoding = sRGBEncoding;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 0.1, 400);

  // A dark studio with a few narrow lights, which is what the metal reflects.
  const studio = new Scene();
  studio.background = new Color(0x020305);
  const panels: [color: number, strength: number, at: Point, size: [number, number]][] = [
    [0xffffff, 9, [-4, 15, 3], [26, 1.6]],
    [0xe6f6ff, 2.6, [6, 9, 16], [12, 0.8]],
    [0xe6f6ff, 2.2, [-4, 7, -16], [14, 0.8]],
    [0xbfe2ea, 3.4, [-17, 2, -7], [1.1, 18]],
    [0xc2cee6, 2.2, [17, 3, -8], [1, 18]],
    [0xffffff, 0.1, [0, 3, 20], [26, 10]],
  ];
  for (const [color, strength, at, size] of panels) {
    const panel = new Mesh(new PlaneGeometry(...size), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), side: DoubleSide }));
    panel.position.set(...at);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  }
  const reflections = new PMREMGenerator(renderer);
  scene.environment = reflections.fromScene(studio, 0.02).texture;
  reflections.dispose();
  const lamp = new PointLight(0xeaf6ff, 0, 60);
  const spark = new PointLight(0x5de0e6, 0, 40);
  scene.add(lamp, spark);

  const manager = new LoadingManager();
  const pictures = new Promise<void>((resolve) => (manager.onLoad = resolve));
  const { group: gun, part, home, materials } = await loadGun(manager);
  await pictures;
  scene.add(gun);
  const body = (name: PartName) => part[name].children[0]!;

  const glow = flashPicture();
  const flash = new Sprite(
    new SpriteMaterial({ map: glow, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, blending: AdditiveBlending }),
  );
  const bullet = makeBullet();
  const sparkPlaces = new BufferAttribute(new Float32Array(SPARKS * 3), 3);
  const sparkLook = new PointsMaterial({ color: 0xbff6ff, size: 0.5, map: glow, toneMapped: false, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const sparks = new Points(new BufferGeometry().setAttribute('position', sparkPlaces), sparkLook);
  sparks.frustumCulled = false;
  scene.add(flash, bullet, sparks);

  /** The time in the music that is being drawn. */
  let now = 0;
  const aim = new Vector3();
  const shoot = (from: Point, to: Point, at: Point, u: number, { at2 = at, roll = 0 }: { at2?: Point; roll?: number } = {}) => {
    camera.position.set(...between(from, to, u));
    aim.set(...between(at, at2, u));
    camera.up.set(0, 1, 0);
    camera.lookAt(aim);
    camera.rotateZ(roll);
  };
  const only = (...names: PartName[]) => PART_NAMES.forEach((name) => (part[name].visible = names.includes(name)));
  const off = (name: PartName, x: number, y: number, z: number) => {
    part[name].position.copy(home[name]);
    part[name].position.x += x;
    part[name].position.y += y;
    part[name].position.z += z;
  };
  /** Turns a part around a pin of the gun. */
  const swing = (name: PartName, pinX: number, pinY: number, angle: number) => {
    const x = home[name].x - pinX;
    const y = home[name].y - pinY;
    part[name].position.set(pinX + x * Math.cos(angle) - y * Math.sin(angle), pinY + x * Math.sin(angle) + y * Math.cos(angle), home[name].z);
    part[name].rotation.z = angle;
  };
  const hammer = (angle: number) => swing('hammer', 8, -1, angle);
  const trigger = (angle: number) => swing('trigger', 1.2, -2.1, angle);
  const hits = (k: number) => [0, 3, 6, 8].map((sixteenth) => bar(k, sixteenth));
  const beat = (k: number, length = 0.3) => hits(k).reduce((most, t) => (now >= t ? Math.max(most, 1 - (now - t) / length) : most), 0);
  const inPieces = (far: number) => {
    for (const name of PART_NAMES) off(name, APART[name][0] * far, APART[name][1] * far, APART[name][2] * far);
    part.controls.scale.z = 1 + 1.6 * far;
  };
  /** How far something is that takes `sixteenths` and starts at `from`. */
  const since = (from: number, sixteenths: number) => (now - from) / (sixteenths * SIXTEENTH);

  /** From, to, and what it shows. It gets how far it is, and answers how much light there is. */
  const SHOTS: readonly (readonly [number, number, (u: number) => number])[] = [
    // One thing in the dark per bar.
    [bar(-7), bar(-6), (u) => {
      only(...ROUNDS.filter((_, i) => now >= bar(-7, i * 3)));
      ROUNDS.forEach((name, i) => {
        part[name].position.set((i - 1) * 1.9, 0, 0);
        part[name].rotation.z = -Math.PI / 2;
        body(name).rotation.x = u * 2 + i;
      });
      shoot([-1.5, 1.6, 11], [1.2, 0.3, 9.4], [0, 0, 0], u);
      lamp.position.set(mix(-7, 7, u), 2, 4);
      return 0.5;
    }],
    [bar(-6), bar(-5), (u) => {
      only('barrel');
      part.barrel.position.set(0, 0, 0);
      body('barrel').rotation.x = u * 4;
      shoot([-14, 1.6, 5], [-7, 1.2, 9], [-6, 0, 0], smooth(u), { at2: [-1.5, 0, 0] });
      lamp.position.set(mix(-12, 4, u), 2.5, 3.5);
      return 0.45;
    }],
    [bar(-5), bar(-4), (u) => {
      only('gripA');
      part.gripA.position.set(0, 0, 0);
      shoot([3, -3, 17], [-0.6, 0.8, 12], [0, -1, 0], easeOut(u), { at2: [0, 0.6, 0], roll: mix(0.25, 0.05, u) });
      lamp.position.set(mix(9, -8, u), mix(-6, 5, u), 2.6);
      return 0.35;
    }],
    [bar(-4), bar(-3), (u) => {
      only('slide');
      part.slide.position.set(0, 0, 0);
      shoot([14, 3.6, 3.4], [1, 3, 4.6], [2, 0.6, 0], smooth(u), { at2: [-9, 0.6, 0], roll: -0.08 });
      lamp.position.set(mix(10, -10, u), 4, 3);
      return 0.5;
    }],
    [bar(-3), bar(-2), (u) => {
      only('frame', 'trigger', 'controls');
      trigger(beat(-3, 0.34) * 0.32);
      shoot([-7, -4.5, 13], [-3, -3.4, 10], [1.2, -3, 0], u, { roll: 0.06 });
      lamp.position.set(mix(-6, 5, u), -1, 5);
      return 0.45;
    }],
    [bar(-2), bar(-1), (u) => {
      only('frame', 'slide', 'hammer', 'controls', 'barrel');
      const falls = bar(-1) - 0.1;
      hammer(-0.85 * (now < falls ? easeOut(u * 1.5) : 1 - slam((now - falls) / 0.08)));
      shoot([21, 4.6, 8], [17.5, 3.4, 6], [8.2, 0.6, 0], easeOut(u));
      lamp.position.set(14, 3, mix(-4, 6, u));
      return 0.5;
    }],
    // The music stops, and everything hangs in the dark.
    [bar(-1), DROP, (u) => {
      inPieces(1.15 - 0.15 * u);
      shoot([-26, -4, 76], [-18, -2, 68], [-1, -2.6, 0], u);
      return 0.42 * slam((u - 0.25) / 0.75);
    }],
    // The drop: the camera jumps an eighth of a circle on each hit.
    [DROP, bar(2), (u) => {
      const jumps = [...hits(0), ...hits(1)].reduce((sum, t) => (now >= t ? sum + easeOut((now - t) / 0.32) : sum), 0);
      inPieces(1 + 0.2 * Math.max(beat(0), beat(1)) + slam(since(bar(1, 11), 5)) * 5);
      const angle = -0.4 + (jumps * Math.PI) / 4;
      const far = 72 - u * 6;
      const from: Point = [Math.sin(angle) * far, 2 + Math.sin(angle) * 8, Math.cos(angle) * far];
      shoot(from, from, [-1, -2.4, 0], 0);
      return 1;
    }],
    // The build: every part arrives in its own way, on a hit.
    [bar(2), bar(3), (u) => {
      only('frame', 'trigger', 'controls');
      off('trigger', 0, -11 * (1 - slam(since(bar(2), 3))), 0);
      part.controls.scale.z = 1 + 7 * (1 - slam(since(bar(2, 4), 4)));
      part.controls.visible = now >= bar(2, 4);
      shoot([-9, 2, 25], [-4, -1, 21], [1.5, -2.2, 0], easeOut(u));
      return 0.9;
    }],
    [bar(3), bar(4, 2), (u) => {
      only('frame', 'trigger', 'controls', 'barrel');
      const x = clamp(since(bar(3), 16));
      const in_ = slam(x * 0.55 + 0.45 * x * x);
      off('barrel', -36 * (1 - in_), 0, 0);
      body('barrel').rotation.x = (1 - in_) * 30;
      shoot([-33, 4.4, 6.5], [-25, 3.4, 8], [-8, 0.8, 0], smooth(u));
      return 0.9;
    }],
    [bar(4, 2), bar(5), (u) => {
      only('frame', 'trigger', 'controls', 'barrel', 'spring');
      const in_ = slam(since(bar(4, 2), 4));
      off('spring', -22 * (1 - in_), 0, 0);
      body('spring').rotation.x = (1 - in_) * 18;
      shoot([-17, -4, 13], [-15, -2.6, 11.5], [-6, 0.4, 0], easeOut(u), { roll: -0.1 });
      return 0.85;
    }],
    [bar(5), bar(6, 6), (u) => {
      only('frame', 'trigger', 'controls', 'barrel', 'spring', 'slide');
      off('slide', now < bar(6) ? mix(-46, 3.6, slam(since(bar(5), 16))) : 3.6 * (1 - slam(since(bar(6, 1), 2))), 0, 0);
      shoot([25, 8.5, 13], [20, 6, 10], [-5, 0.6, 0], smooth(u), { at2: [-1, 0.4, 0] });
      return 1;
    }],
    [bar(6, 6), bar(7), (u) => {
      only('frame', 'trigger', 'controls', 'barrel', 'spring', 'slide', 'hammer');
      hammer(-3.6 * (1 - slam(since(bar(6, 6), 2))));
      shoot([20, 1, 9], [17, 2.6, 7], [8, 0.5, 0], easeOut(u), { roll: 0.08 });
      return 0.9;
    }],
    [bar(7), bar(8), (u) => {
      only(...PART_NAMES.filter((name) => name !== 'mag' && !name.startsWith('round')));
      const open = 1 - slam(since(bar(7), 8));
      off('gripA', 0, 0, 15 * open);
      off('gripB', 0, 0, -15 * open);
      part.gripA.rotation.y = open * 1.5;
      part.gripB.rotation.y = -open * 1.5;
      shoot([46, 3, -6], [38, 0, 3], [4, -4.4, 0], smooth(u));
      return 1;
    }],
    [bar(8), bar(10), (u) => {
      only('mag', ...ROUNDS);
      ROUNDS.forEach((name, i) => {
        const x = since([bar(8, 8), bar(9), bar(9, 6)][i]!, 8) + 1;
        const up = 1 - slam(x);
        part[name].visible = x > 0;
        off(name, 0, 11 * up, 0);
        body(name).rotation.x = up * 9;
        part[name].rotation.z = up * (i % 2 ? 1 : -1) * 1.2;
      });
      shoot([-1, 5.5, 13], [3.4, 4.4, 10.5], [6.4, -3, 0], smooth(u), { at2: [6.2, -2.2, 0] });
      lamp.position.set(0, 3, 5);
      return 0.8;
    }],
    [bar(10), bar(11, 12), (u) => {
      const rise = easeOut(since(bar(10), 16));
      const down = mix(mix(-34, -15.5, rise), 0, slam(since(bar(11, 3), 5)));
      const angle = (1 - rise) * Math.PI * 2;
      const middle = home.mag;
      for (const name of ['mag', ...ROUNDS] as const) {
        off(name, 0, down, 0);
        const x = home[name].x - middle.x;
        const z = home[name].z - middle.z;
        part[name].position.x = middle.x + x * Math.cos(angle) + z * Math.sin(angle);
        part[name].position.z = middle.z - x * Math.sin(angle) + z * Math.cos(angle);
        part[name].rotation.y = angle;
      }
      shoot([-12, -24, 30], [-7, -17, 25], [5, -17, 0], smooth(u * 0.9), { at2: [5, -10.5, 0], roll: mix(-0.12, 0, u) });
      return 1;
    }],
    [bar(11, 12), bar(12), () => {
      only();
      return 0;
    }],
  ];
  /** The whole gun in front of the wordmark. `u` goes from standing beside it to looking into it. */
  const whole = (wall: number, u: number) => {
    const rack = [bar(12), bar(14)].reduce((most, t) => (now >= t && now < t + 0.42 ? Math.sin(((now - t) / 0.42) * Math.PI) : most), 0);
    off('slide', rack * 3.4, 0, 0);
    hammer(u > 0.62 ? -0.85 * easeOut((u - 0.62) * 6) : -0.5 * rack);
    const angle = mix(-0.3 + Math.sin(wall * 0.42) * 0.34, -Math.PI / 2, smooth(u * 1.25));
    const lift = mix(0.1, 0.035, u);
    const far = mix(54, 13, smooth(u));
    const at = between([0, -1.4, 0], [-10.9, 1.32, 0], smooth(u * 1.35));
    const from: Point = [at[0] + Math.sin(angle) * Math.cos(lift) * far, at[1] + Math.sin(lift) * far, at[2] + Math.cos(angle) * Math.cos(lift) * far];
    shoot(from, from, at, 0, { roll: mix(0.1, 0, u) });
    lamp.position.set(-18, mix(12, 5, u), 6);
    return mix(1, 0.5, smooth(u));
  };
  /** A jolt, a glint and sparks where something has just landed. */
  const land = (calm: boolean) => {
    for (const [when, strength, at] of LANDINGS) {
      const t = now - when;
      if (t < 0 || t > 0.6) continue;
      const jolt = Math.exp(-t * 11) * strength * (calm ? 0.15 : 1);
      camera.position.x += Math.sin(t * 95) * jolt * 0.32;
      camera.position.y += Math.cos(t * 83) * jolt * 0.4;
      camera.rotateZ(Math.sin(t * 70) * jolt * 0.012);
      spark.position.set(at[0], at[1], at[2] + 4);
      spark.intensity = jolt * 3;
      sparks.visible = true;
      sparkLook.opacity = clamp(1 - t / 0.45) * strength;
      SPARK_WAYS.forEach((way, i) =>
        sparkPlaces.setXYZ(i, at[0] + way[0] * t * strength, at[1] + way[1] * t * strength - 20 * t * t, at[2] + way[2] * t * strength),
      );
      sparkPlaces.needsUpdate = true;
    }
  };
  /** The shot at the player, with the bullet in slow motion. */
  const fire = (after: number, calm: boolean) => {
    const kick = Math.sin(clamp(after / 0.34) * Math.PI);
    off('slide', 3.4 * kick, 0, 0);
    hammer(0);
    gun.rotation.z = -0.16 * easeOut(after / 0.12) * (1 - smooth((after - 0.15) / 0.5));
    gun.position.y = 0.5 * kick;
    flash.visible = after < 0.2;
    flash.position.set(-12.2, 1.4, 0);
    flash.scale.setScalar(4 + easeOut(after / 0.07) * 15);
    flash.material.opacity = Math.max(0, (calm ? 0.35 : 1) - clamp((after - 0.05) / 0.15));
    flash.material.rotation = 0.4;
    spark.position.set(-14, 2, 0);
    spark.intensity = (calm ? 2 : 6) * Math.exp(-after * 9);
    lamp.position.set(-30, 9, 8);
    const x = slam(0.32 + (after / 0.62) * 0.68);
    bullet.visible = true;
    bullet.position.set(mix(-11, camera.position.x + 1.1, x), mix(1.32, camera.position.y, x), mix(0, camera.position.z, x));
    bullet.rotation.x = after * 30;
    return 0.7;
  };

  const size = (w: number, h: number) => {
    if (!w || !h) return;
    [width, height] = [w, h];
    renderer.setPixelRatio(sharp);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h > 1.55 ? 26 : Math.min(64, (2 * Math.atan((Math.tan((13 * Math.PI) / 180) * 1.55 * h) / w) * 180) / Math.PI);
    camera.updateProjectionMatrix();
  };
  const draw = (at: number, wall: number, calm: boolean) => {
    now = at;
    gun.position.set(0, 0, 0);
    gun.rotation.set(0, 0, 0);
    for (const name of PART_NAMES) {
      off(name, 0, 0, 0);
      part[name].rotation.set(0, 0, 0);
      part[name].scale.set(1, 1, 1);
      part[name].visible = true;
      body(name).rotation.set(0, 0, 0);
    }
    flash.visible = sparks.visible = bullet.visible = false;
    spark.intensity = 0;
    lamp.position.set(-10, 8, 12);
    let light = 0;
    const shot = SHOTS.find(([from, to]) => at >= from && at < to);
    if (shot) light = shot[2]((at - shot[0]) / (shot[1] - shot[0]));
    else if (at >= HOLD.from) light = whole(wall, clamp((at - HOLD.to) / (END - HOLD.to - 0.5)));
    else only();
    land(calm);
    if (at >= END) light = fire(at - END, calm);
    for (const material of materials) material.envMapIntensity = light;
    lamp.intensity = light * 1.5;
    renderer.render(scene, camera);
  };
  size(canvas.clientWidth, canvas.clientHeight);
  // Everything goes to the graphics card now, so no shot stutters the first time it is seen.
  for (const at of [bar(-6.5), bar(0.2), bar(9.5), bar(13), END + 0.05]) draw(at, 0, true);
  draw(0, 0, true);
  return {
    size,
    draw,
    ease() {
      if (sharp <= 0.5) return;
      sharp = Math.max(0.5, sharp * 0.75);
      size(width, height);
    },
    end() {
      // The game needs the graphics card from here on.
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

function flashPicture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext('2d')!;
  pen.translate(128, 128);
  const glow = (radius: number, ...colors: string[]) => {
    const fill = pen.createRadialGradient(0, 0, 0, 0, 0, radius);
    colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
    pen.fillStyle = fill;
    pen.beginPath();
    pen.arc(0, 0, radius, 0, 7);
    pen.fill();
  };
  glow(127, 'rgba(150,240,255,.8)', 'rgba(60,190,230,.34)', 'rgba(0,74,173,.1)', 'rgba(0,74,173,0)');
  for (let i = 0; i < 7; i++) {
    pen.save();
    pen.rotate(i * 2.4);
    pen.scale(1, 0.07 + 0.03 * (i % 3));
    glow(70 + i * 8, '#fff', 'rgba(200,250,255,.7)', 'rgba(93,224,230,0)');
    pen.restore();
  }
  glow(46, '#fff', 'rgba(255,255,255,.9)', 'rgba(170,244,255,0)');
  return new CanvasTexture(canvas);
}

function makeBullet(): Group {
  const outline = [[0, 0.42], [0.13, 0.36], [0.17, 0.03], [0.2, 0], [0.24, 0.03], [0.35, 0.3], [0.42, 0.62], [0.45, 0.95], [0.45, 1.5], [0, 1.5]] as const;
  const bullet = new Group();
  const slug = new Mesh(
    new LatheGeometry(outline.map(([x, y]) => new Vector2(x, y)), 40),
    new MeshStandardMaterial({ color: 0x7a3010, metalness: 1, roughness: 0.38, envMapIntensity: 0.55, side: DoubleSide }),
  );
  slug.rotation.z = -Math.PI / 2;
  bullet.add(slug);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const groove = new Mesh(new BoxGeometry(0.32, 0.022, 0.2), new MeshBasicMaterial({ color: 0x120703 }));
    groove.position.set(0.2, -Math.sin(angle) * 0.27, Math.cos(angle) * 0.27);
    groove.rotation.x = angle;
    bullet.add(groove);
  }
  return bullet;
}
