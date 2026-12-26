// The people and vehicles. A unit on foot is a band of people, so each of them is small and kept simple;
// vehicles are seen mostly from above, so that is where their detail is. The team's colour is on
// whatever is seen best.
import {
  ARM_L, ARM_R, BLACK, CANVAS, CLOTH, DARK, GLASS, GOLD, GUN, LAMP, LEATHER, LIGHT, NAVY, SAFETY, SAND, Shape, SHIN_L, SHIN_R, SKIN, STEEL, STILL, TAIL, TEAM, THIGH_L, THIGH_R,
} from './shape.ts';

export type PersonModel = 'rifleman' | 'scout' | 'shield' | 'breacher' | 'agent' | 'officer' | 'bearer' | 'head' | 'guard' | 'person';
export type CarModel = 'van' | 'loaded' | 'crew' | 'truck' | 'armour';
export type ModelName = PersonModel | CarModel | 'object';

/** Everybody walks on the same legs: the shader bends them at hip (0.5) and knee (0.27). */
const legs = (cloth: number, boots: number, wide = 1): Shape => {
  const s = new Shape();
  for (const [side, thigh, shin] of [[-1, THIGH_L, SHIN_L], [1, THIGH_R, SHIN_R]]) {
    const x = side * 0.062 * wide;
    s.loft([[0.25, 0.046 * wide, 0.05, x], [0.42, 0.062 * wide, 0.068, x], [0.52, 0.06 * wide, 0.062, x]], cloth, thigh, 6);
    s.loft([[0.05, 0.04 * wide, 0.044, x], [0.18, 0.047 * wide, 0.052, x, -0.004], [0.29, 0.044 * wide, 0.046, x]], cloth, shin, 6);
    s.box(x, 0.03, 0, 0.088 * wide, 0.17, 0.09, boots, shin, 0.86);
  }
  return s;
};

const trunk = (s: Shape, coat: number, wide = 1): Shape =>
  s.loft([[0.45, 0.115 * wide, 0.08], [0.56, 0.112 * wide, 0.082], [0.71, 0.148 * wide, 0.094], [0.79, 0.135 * wide, 0.08], [0.835, 0.05, 0.05]], coat);

const face = (s: Shape): Shape =>
  s.loft([[0.82, 0.045, 0.05, 0, 0.005], [0.86, 0.068, 0.074, 0, 0.012], [0.92, 0.078, 0.084, 0, 0.01], [0.98, 0.05, 0.056]], SKIN, STILL, 7);

const helmet = (s: Shape, material: number, brim = 0.106): Shape =>
  s.loft([[0.905, brim, brim + 0.012], [0.925, 0.1, 0.108], [0.985, 0.084, 0.09], [1.025, 0.04, 0.045]], material);

/** Both hands at a gun held across the body; `long` is how far it reaches forward. */
const armed = (s: Shape, sleeve: number, long: number, wide = 1): Shape =>
  s.limb([-0.155 * wide, 0, 0.765], [-0.165 * wide, 0.09, 0.61], 0.05, 0.042, sleeve, GUN).limb([-0.165 * wide, 0.09, 0.61], [0.02, 0.27, 0.655], 0.042, 0.034, sleeve, GUN)
    .limb([0.155 * wide, 0, 0.765], [0.185 * wide, -0.02, 0.6], 0.05, 0.042, sleeve, GUN).limb([0.185 * wide, -0.02, 0.6], [0.08, 0.11, 0.635], 0.042, 0.034, sleeve, GUN)
    .box(0.065, 0.12, 0.635, 0.042, 0.3, 0.062, BLACK, GUN).box(0.065, -0.06, 0.62, 0.036, 0.13, 0.075, LEATHER, GUN)
    .limb([0.065, 0.24, 0.67], [0.065, long, 0.67], 0.016, 0.014, BLACK, GUN, 4).box(0.065, 0.1, 0.56, 0.03, 0.05, 0.085, BLACK, GUN);

const swinging = (s: Shape, sleeve: number, wide = 1): Shape =>
  s.limb([-0.16 * wide, 0, 0.77], [-0.185 * wide, 0.02, 0.6], 0.048, 0.04, sleeve, ARM_L).limb([-0.185 * wide, 0.02, 0.6], [-0.165 * wide, 0.08, 0.45], 0.04, 0.034, sleeve, ARM_L)
    .limb([0.16 * wide, 0, 0.77], [0.185 * wide, 0.02, 0.6], 0.048, 0.04, sleeve, ARM_R).limb([0.185 * wide, 0.02, 0.6], [0.165 * wide, 0.08, 0.45], 0.04, 0.034, sleeve, ARM_R);

const vest = (s: Shape, material: number, wide = 1): Shape =>
  s.loft([[0.53, 0.125 * wide, 0.1], [0.7, 0.152 * wide, 0.112], [0.775, 0.125 * wide, 0.096]], material);
const pack = (s: Shape, material: number, h = 0.24): Shape => s.box(0, -0.145, 0.54, 0.2, 0.12, h, material, STILL, 0.88);

/** A coat down to the knees. */
const coat = (s: Shape, material: number, wide = 1): Shape =>
  s.loft([[0.24, 0.155 * wide, 0.13], [0.45, 0.13 * wide, 0.098], [0.56, 0.118 * wide, 0.088], [0.71, 0.152 * wide, 0.1], [0.79, 0.138 * wide, 0.085], [0.835, 0.055, 0.055]], material);
const hat = (s: Shape, material: number, band: number): Shape =>
  s.loft([[0.945, 0.15, 0.16], [0.962, 0.145, 0.155]], material, STILL, 10).loft([[0.955, 0.09, 0.098], [0.985, 0.088, 0.096]], band).loft([[0.983, 0.087, 0.095], [1.05, 0.068, 0.078], [1.06, 0.04, 0.05]], material);

const car = (): Shape => new Shape();

/** Lamps in front and behind. */
const lights = (s: Shape, x: number, front: number, back: number, z: number, high = 0.05): Shape => {
  for (const side of [-1, 1]) {
    const [a, b] = [side * x - 0.045, side * x + 0.045];
    s.face([[b, front, z], [a, front, z], [a, front, z + high], [b, front, z + high]], LAMP);
    s.face([[a, back, z], [b, back, z], [b, back, z + high], [a, back, z + high]], TAIL);
  }
  return s;
};

const delivery = (): Shape =>
  lights(car().wheels(0.315, 0.43, 0.115, 0.1).wheels(0.315, -0.42, 0.115, 0.1)
    .hull([[-0.7, 0.13], [-0.7, 0.2], [-0.7, 0.72], [-0.66, 0.79], [0.2, 0.79], [0.27, 0.76], [0.47, 0.49], [0.66, 0.43], [0.71, 0.35], [0.71, 0.2], [0.71, 0.13]], 0.31, 0.035, TEAM, { 0: BLACK, 8: DARK, 9: BLACK, 10: BLACK })
    // Windscreen, side windows, a dark line round the belt, and the doors behind.
    .face([[-0.24, 0.3, 0.728], [-0.255, 0.459, 0.513], [0.255, 0.459, 0.513], [0.24, 0.3, 0.728]], GLASS)
    .sides(0.314, [[0.12, 0.52], [0.4, 0.52], [0.25, 0.7], [0.12, 0.7]], GLASS).sides(0.313, [[-0.64, 0.24], [0.62, 0.24], [0.62, 0.29], [-0.64, 0.29]], DARK)
    .sides(0.313, [[0.075, 0.3], [0.088, 0.3], [0.088, 0.72], [0.075, 0.72]], DARK)
    .face([[-0.22, -0.704, 0.52], [-0.02, -0.704, 0.52], [-0.02, -0.704, 0.69], [-0.22, -0.704, 0.69]], GLASS).face([[0.02, -0.704, 0.52], [0.22, -0.704, 0.52], [0.22, -0.704, 0.69], [0.02, -0.704, 0.69]], GLASS)
    // On the roof: a white panel, ribs and a hatch.
    .face([[-0.21, -0.6, 0.794], [0.21, -0.6, 0.794], [0.21, 0.02, 0.794], [-0.21, 0.02, 0.794]], LIGHT)
    .box(0, -0.47, 0.794, 0.42, 0.018, 0.012, STEEL).box(0, -0.29, 0.794, 0.42, 0.018, 0.012, STEEL).box(0, -0.11, 0.794, 0.42, 0.018, 0.012, STEEL)
    .box(-0.345, 0.37, 0.52, 0.06, 0.035, 0.08, BLACK).box(0.345, 0.37, 0.52, 0.06, 0.035, 0.08, BLACK), 0.22, 0.715, -0.706, 0.31);

const crate = (s: Shape, x: number, y: number, z: number, w: number, d: number, h: number): Shape =>
  s.box(x, y, z, w, d, h, GOLD).box(x, y, z + h * 0.4, w + 0.012, 0.035, h * 0.62, LEATHER).box(x, y, z + h * 0.4, 0.035, d + 0.012, h * 0.62, LEATHER);

export const MODELS: Record<ModelName, Shape> = {
  rifleman: pack(armed(vest(helmet(face(trunk(legs(CLOTH, BLACK), CLOTH)), TEAM), TEAM), CLOTH, 0.44), DARK),
  /** A softer hat, no pack: so that a band does not look cast in one mould. */
  scout: armed(vest(face(trunk(legs(CLOTH, LEATHER), CLOTH)), TEAM), TEAM, 0.52).loft([[0.925, 0.092, 0.1], [0.985, 0.085, 0.094], [1.005, 0.05, 0.056]], TEAM).box(0, 0.11, 0.93, 0.13, 0.1, 0.016, TEAM).box(-0.1, -0.11, 0.5, 0.12, 0.09, 0.14, LEATHER),
  shield: helmet(face(trunk(legs(BLACK, BLACK, 1.15), BLACK, 1.15)), SAFETY).box(0, 0.06, 0.88, 0.14, 0.05, 0.07, GLASS)
    .limb([-0.175, 0, 0.765], [-0.14, 0.17, 0.6], 0.056, 0.045, BLACK, GUN).limb([0.175, 0, 0.765], [0.14, 0.17, 0.6], 0.056, 0.045, BLACK, GUN)
    .hull([[0.2, 0.16], [0.2, 0.86], [0.24, 0.86], [0.24, 0.16]], 0.21, 0.02, TEAM).face([[0.13, 0.246, 0.68], [-0.13, 0.246, 0.68], [-0.13, 0.246, 0.79], [0.13, 0.246, 0.79]], GLASS),
  breacher: pack(armed(vest(helmet(face(trunk(legs(BLACK, BLACK, 1.12), BLACK, 1.12)), SAFETY), TEAM, 1.12), BLACK, 0.38, 1.12), SAFETY, 0.3).limb([0.15, -0.2, 0.42], [0.15, -0.2, 0.92], 0.018, 0.018, STEEL),
  agent: hat(swinging(coat(face(legs(NAVY, BLACK)), SAND), SAND), SAND, TEAM).loft([[0.76, 0.1, 0.09], [0.83, 0.075, 0.075]], TEAM),
  officer: swinging(vest(face(trunk(legs(CLOTH, BLACK, 1.05), TEAM, 1.05)), DARK, 1.02), TEAM, 1.05).loft([[0.94, 0.1, 0.108, 0.012], [0.985, 0.112, 0.112, 0.03], [1.01, 0.07, 0.07, 0.04]], GOLD),
  bearer: pack(swinging(helmet(face(trunk(legs(CLOTH, BLACK), CLOTH)), TEAM), CLOTH), DARK, 0.3).limb([0.07, -0.2, 0.6], [0.07, -0.2, 1.75], 0.014, 0.01, STEEL)
    .face([[0.08, -0.2, 1.42], [0.5, -0.24, 1.38], [0.5, -0.24, 1.66], [0.08, -0.2, 1.7]], TEAM).face([[0.08, -0.202, 1.7], [0.5, -0.242, 1.66], [0.5, -0.242, 1.38], [0.08, -0.202, 1.42]], TEAM),
  head: hat(swinging(coat(face(legs(NAVY, BLACK, 1.1)), NAVY, 1.15), NAVY, 1.15), NAVY, GOLD).loft([[0.72, 0.185, 0.12], [0.8, 0.15, 0.1], [0.84, 0.08, 0.08]], TEAM).box(0, 0.108, 0.5, 0.06, 0.03, 0.25, LIGHT).box(0.215, 0.06, 0.28, 0.055, 0.2, 0.15, LEATHER, ARM_R),
  guard: armed(vest(face(trunk(legs(NAVY, BLACK, 1.05), NAVY, 1.08)), TEAM, 1.05), NAVY, 0.3, 1.08).loft([[0.93, 0.086, 0.094], [0.985, 0.075, 0.08], [1, 0.04, 0.04]], BLACK),
  person: swinging(face(trunk(legs(STEEL, LEATHER), LIGHT)), LIGHT).loft([[0.925, 0.088, 0.095, 0, -0.008], [0.985, 0.075, 0.08, 0, -0.01], [1.005, 0.04, 0.04]], LEATHER),
  van: delivery(),
  loaded: crate(crate(crate(delivery(), -0.09, -0.12, 0.806, 0.22, 0.24, 0.16), 0.1, -0.42, 0.806, 0.2, 0.26, 0.13), -0.11, -0.46, 0.806, 0.18, 0.2, 0.19),
  crew: lights(car().wheels(0.315, 0.43, 0.12, 0.1).wheels(0.315, -0.46, 0.12, 0.1)
    .hull([[0.02, 0.15], [0.02, 0.72], [0.06, 0.76], [0.3, 0.76], [0.47, 0.5], [0.69, 0.45], [0.73, 0.38], [0.73, 0.15]], 0.31, 0.035, TEAM, { 6: DARK, 7: BLACK })
    .face([[-0.24, 0.325, 0.728], [-0.255, 0.459, 0.522], [0.255, 0.459, 0.522], [0.24, 0.325, 0.728]], GLASS).sides(0.314, [[0.08, 0.5], [0.42, 0.5], [0.28, 0.68], [0.08, 0.68]], GLASS)
    .box(0, -0.38, 0.18, 0.6, 0.8, 0.12, STEEL).box(-0.29, -0.38, 0.3, 0.025, 0.8, 0.13, TEAM).box(0.29, -0.38, 0.3, 0.025, 0.8, 0.13, TEAM).box(0, -0.77, 0.3, 0.6, 0.025, 0.13, TEAM)
    .limb([-0.18, -0.74, 0.36], [-0.18, 0, 0.36], 0.05, 0.05, LIGHT, STILL, 7).limb([-0.08, -0.74, 0.36], [-0.08, 0, 0.36], 0.05, 0.05, LIGHT, STILL, 7).limb([-0.13, -0.74, 0.45], [-0.13, 0, 0.45], 0.05, 0.05, LIGHT, STILL, 7)
    .box(0.14, -0.12, 0.3, 0.22, 0.2, 0.18, SAFETY).box(0.14, -0.5, 0.3, 0.16, 0.16, 0.2, SAFETY).limb([0.14, -0.5, 0.5], [0.14, -0.2, 0.92], 0.04, 0.03, SAFETY).limb([0.14, -0.2, 0.92], [0.08, -0.72, 1.02], 0.03, 0.022, SAFETY).limb([0.08, -0.72, 1.02], [0.08, -0.72, 0.72], 0.01, 0.01, BLACK, STILL, 4)
    .loft([[0.76, 0.045, 0.045, 0, 0.17], [0.82, 0.035, 0.035, 0, 0.17]], LAMP), 0.22, 0.735, -0.786, 0.31),
  truck: lights((() => {
    const s = car().wheels(0.34, 0.66, 0.14, 0.12).wheels(0.34, -0.45, 0.14, 0.12).wheels(0.34, -0.75, 0.14, 0.12)
      .box(0, -0.05, 0.18, 0.46, 1.9, 0.1, BLACK)
      .hull([[0.42, 0.18], [0.42, 0.88], [0.47, 0.93], [0.76, 0.93], [0.92, 0.56], [0.96, 0.5], [0.96, 0.18]], 0.33, 0.04, TEAM, { 5: DARK, 6: BLACK })
      .face([[-0.26, 0.785, 0.88], [-0.275, 0.908, 0.596], [0.275, 0.908, 0.596], [0.26, 0.785, 0.88]], GLASS).sides(0.334, [[0.52, 0.58], [0.84, 0.58], [0.74, 0.84], [0.52, 0.84]], GLASS)
      .box(0, -0.32, 0.27, 0.68, 1.34, 0.2, DARK);
    // Canvas over hoops.
    const arch: Array<[number, number]> = [[0.335, 0.47], [0.335, 0.84], [0.26, 0.97], [0.1, 1.03], [-0.1, 1.03], [-0.26, 0.97], [-0.335, 0.84], [-0.335, 0.47]];
    const [back, front] = [-0.98, 0.34];
    for (let i = 1; i < arch.length; i++) {
      const [[ax, az], [bx, bz]] = [arch[i - 1], arch[i]];
      s.face([[ax, back, az], [ax, front, az], [bx, front, bz], [bx, back, bz]], i === 4 || i === 3 || i === 5 ? TEAM : CANVAS);
      for (const y of [-0.98, -0.65, -0.32, 0.01, 0.3]) s.face([[ax * 1.02, y, az * 1.008], [ax * 1.02, y + 0.035, az * 1.008], [bx * 1.02, y + 0.035, bz * 1.008], [bx * 1.02, y, bz * 1.008]], DARK);
    }
    s.face(arch.map(([x, z]) => [x, front, z]), CANVAS);
    return s.face(arch.map(([x, z]): [number, number, number] => [x, back, z]).reverse(), BLACK);
  })(), 0.24, 0.965, -0.986, 0.32),
  armour: lights(car().wheels(0.37, 0.56, 0.15, 0.13).wheels(0.37, 0, 0.15, 0.13).wheels(0.37, -0.56, 0.15, 0.13)
    .hull([[-0.86, 0.3], [-0.8, 0.58], [-0.68, 0.64], [0.3, 0.64], [0.62, 0.5], [0.9, 0.36], [0.84, 0.18], [-0.78, 0.18]], 0.36, 0.09, CLOTH, { 5: BLACK, 6: BLACK })
    .box(0, -0.38, 0.64, 0.42, 0.5, 0.012, TEAM).box(-0.31, 0, 0.53, 0.1, 1.24, 0.03, TEAM).box(0.31, 0, 0.53, 0.1, 1.24, 0.03, TEAM)
    .box(-0.11, 0.47, 0.565, 0.13, 0.05, 0.06, GLASS).box(0.11, 0.47, 0.565, 0.13, 0.05, 0.06, GLASS)
    .loft([[0.64, 0.25, 0.28, 0, 0.02], [0.68, 0.26, 0.3, 0, 0.02], [0.82, 0.2, 0.22, 0, 0], [0.85, 0.15, 0.17, 0, 0]], TEAM, STILL, 10)
    .box(0, 0.27, 0.69, 0.13, 0.12, 0.1, CLOTH).limb([0, 0.3, 0.74], [0, 0.98, 0.76], 0.032, 0.026, BLACK, STILL, 7).limb([0, 0.96, 0.76], [0, 1.06, 0.763], 0.042, 0.042, BLACK, STILL, 7)
    .loft([[0.85, 0.075, 0.075, -0.06, -0.04], [0.89, 0.065, 0.065, -0.06, -0.04]], DARK).box(0.13, 0.02, 0.84, 0.05, 0.09, 0.08, GLASS).limb([0.2, -0.75, 0.6], [0.22, -0.82, 1.3], 0.01, 0.006, BLACK, STILL, 4)
    .box(-0.24, -0.72, 0.6, 0.14, 0.2, 0.12, CANVAS), 0.27, 0.88, -0.862, 0.34),
  object: crate(new Shape(), 0, 0, 0, 0.42, 0.42, 0.36),
};
