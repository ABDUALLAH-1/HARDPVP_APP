import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  TextureLoader,
  Vector3,
  sRGBEncoding,
  type LoadingManager,
  type Texture,
} from 'three';
import engraving from './engraving.png';
import engravingNormal from './engraving-normal.png';
import partsUrl from './m9.bin?url';
import color from './m9-color.jpg';
import normal from './m9-normal.jpg';
import orm from './m9-orm.jpg';

type Slice = readonly [offset: number, length: number];
interface PartData {
  /** Where its middle sits in the whole gun. */
  at: readonly [number, number, number];
  points: Slice;
  normals: Slice;
  uv: Slice;
  faces: Slice;
}

/**
 * "Beretta M9" by emran.bayati, CC BY 4.0, https://sketchfab.com/3d-models/beretta-m9-d1200d9aa28f466484f7d3fdd7724e76.
 * Modified: taken apart, and the maker's text on the slide replaced by the wordmark. The licence wants the name shown,
 * which the loading film does. In centimetres, and the muzzle points to -x. The numbers are places in m9.bin.
 */
const PARTS = {
  frame: { at: [1.19, -5.57, 0.01], points: [0, 5100], normals: [20400, 5100], uv: [40800, 3400], faces: [54400, 5889] },
  trigger: { at: [1.55, -3.33, 0.01], points: [66180, 744], normals: [69156, 744], uv: [72132, 496], faces: [74116, 870] },
  controls: { at: [2.02, -2.73, 0], points: [75856, 3351], normals: [89260, 3351], uv: [102664, 2234], faces: [111600, 3342] },
  gripA: { at: [7.33, -5.6, 1.25], points: [118284, 930], normals: [122004, 930], uv: [125724, 620], faces: [128204, 1053] },
  gripB: { at: [7.33, -5.6, -1.23], points: [130312, 930], normals: [134032, 930], uv: [137752, 620], faces: [140232, 1053] },
  mag: { at: [6.8, -6.2, 0], points: [142340, 1335], normals: [147680, 1335], uv: [153020, 890], faces: [156580, 1524] },
  round1: { at: [5.93, -2.75, 0.18], points: [159628, 1077], normals: [163936, 1077], uv: [168244, 718], faces: [171116, 1068] },
  round2: { at: [5.8, -2, -0.09], points: [159628, 1077], normals: [163936, 1077], uv: [168244, 718], faces: [171116, 1068] },
  round3: { at: [5.75, -1.19, 0.01], points: [159628, 1077], normals: [163936, 1077], uv: [168244, 718], faces: [171116, 1068] },
  barrel: { at: [-4.34, 1.32, 0.01], points: [173252, 1269], normals: [178328, 1269], uv: [183404, 846], faces: [186788, 1572] },
  spring: { at: [-5.37, -0.66, 0.01], points: [189932, 201], normals: [190736, 201], uv: [191540, 134], faces: [192076, 240] },
  slide: { at: [-0.36, 0.76, 0.01], points: [192556, 7272], normals: [221644, 7272], uv: [250732, 4848], faces: [270124, 6630] },
  hammer: { at: [8.51, 0.24, 0], points: [283384, 462], normals: [285232, 462], uv: [287080, 308], faces: [288312, 450] },
} satisfies Record<string, PartData>;
export type PartName = keyof typeof PARTS;
export const PART_NAMES = Object.keys(PARTS) as PartName[];

export interface Gun {
  group: Group;
  part: Record<PartName, Group>;
  /** Where each part belongs. */
  home: Record<PartName, Vector3>;
  materials: MeshStandardMaterial[];
}

export async function loadGun(manager: LoadingManager): Promise<Gun> {
  const data = await (await fetch(partsUrl)).arrayBuffer();
  const loader = new TextureLoader(manager);
  const texture = (url: string, { srgb = false, flip = true } = {}): Texture => {
    const made = loader.load(url);
    made.flipY = flip;
    made.anisotropy = 8;
    if (srgb) made.encoding = sRGBEncoding;
    return made;
  };
  const rough = texture(orm, { flip: false });
  const metal = new MeshStandardMaterial({
    map: texture(color, { srgb: true, flip: false }),
    normalMap: texture(normal, { flip: false }),
    roughnessMap: rough,
    metalnessMap: rough,
    color: 0x54575b,
    side: DoubleSide,
  });
  /** The wordmark, cut into the metal: dark ground and lit edges. */
  const cut = new MeshStandardMaterial({
    map: texture(engraving, { srgb: true }),
    normalMap: texture(engravingNormal),
    metalness: 0.9,
    roughness: 0.42,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const group = new Group();
  const part = {} as Gun['part'];
  const home = {} as Gun['home'];
  for (const name of PART_NAMES) {
    const { at, points, normals, uv, faces } = PARTS[name] as unknown as PartData;
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(data.slice(points[0], points[0] + points[1] * 4)), 3));
    shape.setAttribute('normal', new BufferAttribute(new Float32Array(data, normals[0], normals[1]), 3));
    shape.setAttribute('uv', new BufferAttribute(new Float32Array(data, uv[0], uv[1]), 2));
    shape.setIndex(new BufferAttribute(new Uint16Array(data, faces[0], faces[1]), 1));
    shape.translate(-at[0], -at[1], -at[2]);
    part[name] = new Group();
    part[name].add(new Mesh(shape, metal));
    home[name] = new Vector3(...at);
    group.add(part[name]);
  }

  const mark = new PlaneGeometry(2.5, 1.067);
  const near = new Mesh(mark, cut);
  near.position.set(-3.3, -0.24, 1.139);
  near.rotation.x = -0.023;
  const far = new Mesh(mark, cut);
  far.position.set(-3.3, -0.24, -1.142);
  far.rotation.y = Math.PI;
  part.slide.add(near, far);

  // Plain plates over the maker's name on the grip.
  const plate = new MeshStandardMaterial({ color: 0x08090b, roughness: 0.5, metalness: 0.3, side: DoubleSide });
  for (const [name, side] of [['gripA', 1], ['gripB', -1]] as const) {
    const disc = new Mesh(new CircleGeometry(1.02, 48), plate);
    disc.position.set(7.155, -4.99, side * 1.44).sub(home[name]);
    part[name].add(disc);
  }
  return { group, part, home, materials: [metal, cut] };
}
