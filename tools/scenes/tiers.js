// DVLD: how a new license travels through the three tiers and into the database.
// Real names: IssueDrivingLicenseForTheFirstTime (form), clsLicense, clsLicenseData, table Licenses.
// Every small block is one class (14 and 15), every small drum is one table (14).

import { Color, Group } from 'three';
import { COLORS, block, createWorld, drum, join, lamp, mix, paint, smooth } from './kit.js';

const GAP = 1.55; // height between two tiers
const SLAB = [5.6, 0.16, 3.0];
const LEVEL = [3, 2, 1, 0].map((n) => n * GAP);
const SPOT = [1.95, 0.95]; // the license parts stand in the same place on every tier

// count places in rows, starting next to the viewer, where the license part stands.
function grid(count, columns, stepX, stepZ) {
  return Array.from({ length: count }, (_, i) => [SPOT[0] - (i % columns) * stepX, SPOT[1] - Math.floor(i / columns) * stepZ]);
}

export function tiers() {
  const world = createWorld({
    width: 10.5, aspect: 1.2, center: [0, 3.12, 0], pitch: 0.4,
    marks: {
      form: [-2.8, LEVEL[0] + 0.1, 1.6], business: [-2.8, LEVEL[1] + 0.1, 1.6],
      data: [-2.8, LEVEL[2] + 0.1, 1.6], sql: [-2.8, LEVEL[3] + 0.1, 1.6],
    },
  });
  const { scene } = world;

  const slabs = LEVEL.map((y) => {
    const material = paint(COLORS.plate, true);
    block(scene, SLAB, material, [0, y, 0], 0.07).castShadow = false; // every tier stays bright
    return material;
  });
  const floor = (n) => LEVEL[n] + SLAB[1];

  /* Tier 1: a Windows Forms window */
  const form = new Group();
  block(form, [2.9, 1.75, 0.14], COLORS.porcelain, [0, 0.12, 0], 0.05);
  block(form, [2.9, 0.26, 0.16], COLORS.leaf, [0, 1.62, 0], 0.05);
  [0, 1, 2].forEach((i) => block(form, [0.1, 0.1, 0.18], i === 2 ? COLORS.fault : COLORS.porcelain, [0.98 + i * 0.17, 1.7, 0], 0.02));
  block(form, [0.62, 0.72, 0.05], '#9fd9c1', [-0.98, 0.72, 0.07], 0.03);
  drum(form, 0.13, 0.05, COLORS.leaf, [-0.98, 1.08, 0.08], 0.13, 20).rotation.x = Math.PI / 2;
  block(form, [0.4, 0.2, 0.06], COLORS.leaf, [-0.98, 0.76, 0.08], 0.05);
  [0, 1, 2].forEach((i) => {
    block(form, [0.5, 0.09, 0.05], COLORS.leaf, [-0.28, 1.28 - i * 0.27, 0.07], 0.01);
    block(form, [1.0, 0.16, 0.05], '#cfe8dd', [0.68, 1.245 - i * 0.27, 0.07], 0.02);
  });
  const button = paint(COLORS.gold, true);
  block(form, [0.8, 0.24, 0.08], button, [0.78, 0.24, 0.07], 0.05);
  form.position.set(-0.75, floor(0), -0.5);
  scene.add(form);

  /* Tiers 2 and 3: one block per class. Database: one drum per table */
  const chosen = [null];
  const classes = (tier, list) => list.forEach(([x, z], i) => {
    if (i === 0) {
      chosen[tier] = paint(COLORS.gold, true);
      block(scene, [0.5, 0.62, 0.5], chosen[tier], [x, floor(tier), z], 0.06);
    } else {
      block(scene, [0.42, 0.3, 0.42], COLORS.porcelain, [x, floor(tier), z], 0.05);
    }
  });
  classes(1, grid(14, 7, 0.66, 0.92));
  classes(2, grid(15, 8, 0.6, 0.92));
  grid(14, 7, 0.66, 0.92).forEach(([x, z], i) => {
    if (i === 0) chosen[3] = paint(COLORS.gold, true);
    drum(scene, i ? 0.21 : 0.27, i ? 0.26 : 0.56, i ? COLORS.porcelain : chosen[3], [x, floor(3), z], undefined, 28);
    if (!i) drum(scene, 0.275, 0.05, COLORS.amber, [x, floor(3) + 0.25, z], undefined, 28);
  });

  /* The license moves on a thin pole through all tiers */
  drum(scene, 0.028, LEVEL[0] + 0.9, lamp(COLORS.mint), [SPOT[0], floor(3), SPOT[1]], 0.028, 10).castShadow = false;
  const parcel = block(scene, [0.34, 0.34, 0.34], COLORS.mint, [0, 0, 0], 0.07);

  /* The printed card at the end */
  const card = new Group();
  block(card, [1.45, 0.92, 0.09], COLORS.gold, [0, 0, 0], 0.08);
  block(card, [1.45, 0.2, 0.1], COLORS.leaf, [0, 0.68, 0], 0.05);
  block(card, [0.38, 0.44, 0.1], COLORS.porcelain, [-0.45, 0.14, 0], 0.03);
  [0, 1, 2].forEach((i) => block(card, [0.62 - i * 0.12, 0.07, 0.1], COLORS.amber, [0.27 - i * 0.06, 0.47 - i * 0.15, 0], 0.01));
  scene.add(card);

  join(scene, [parcel]);

  const depth = world.glide(0, 0.7);
  const glow = LEVEL.map((_, i) => world.glide(i === 0 ? 1 : 0, 0.35));
  const printed = world.glide(0, 0.6);
  const [calm, bright] = [new Color(COLORS.plate), new Color('#2aa67b')];
  const [sand, gold] = [new Color('#c9a24a'), new Color(COLORS.gold)];
  let time = 0;

  return {
    ...world,
    get moving() { return world.moving; },
    alive: true, // the parcel floats
    setStep(step) {
      depth.target = step;
      glow.forEach((g, i) => { g.target = i === step ? 1 : 0; });
      printed.target = step === 3 ? 1 : 0;
    },
    tick(seconds) { time += seconds; },
    pose() {
      const stops = LEVEL.map((y, i) => y + SLAB[1] + [0.45, 0.9, 0.9, 0.86][i]);
      const n = Math.min(Math.floor(depth.value), 2);
      parcel.position.set(SPOT[0], mix(stops[n], stops[n + 1], smooth(depth.value - n)) + Math.sin(time * 2) * 0.04, SPOT[1]);
      parcel.rotation.y = time * 0.7;
      slabs.forEach((material, i) => material.color.lerpColors(calm, bright, glow[i].value));
      chosen.forEach((material, i) => material?.color.lerpColors(sand, gold, glow[i].value));
      card.visible = printed.value > 0.02;
      card.scale.setScalar(Math.max(smooth(printed.value), 0.001));
      card.position.set(1.75, mix(floor(0) - 0.2, floor(0) + 0.55, printed.value) + Math.sin(time * 1.6) * 0.03, 1.2);
    },
  };
}
