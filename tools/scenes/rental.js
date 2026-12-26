// Car rental: one booking from the request to the return.
// Statuses come from the bookings migration (pending, confirmed, active, completed). The pickup
// and return code comes from HandoverHostRepository.php: 8 characters, valid for 10 minutes.

import { BoxGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, Shape } from 'three';
import { COLORS, add, ball, block, clamp, createWorld, drum, join, lamp, mix, paint, smooth, tree } from './kit.js';

const TOP = 0.18;
const ROAD_Z = 1.45;
const HOME = [-1.35, -0.55];
const AWAY = 2.55;
const CORNER = 0.75;

// The way of the car: out of the drive, around the corner, along the road.
const STRAIGHT = ROAD_Z - HOME[1] - CORNER;
const ARC = (Math.PI / 2) * CORNER;
const REST = AWAY - HOME[0] - CORNER;
const LENGTH = STRAIGHT + ARC + REST;
function carAt(t) {
  const gone = t * LENGTH;
  if (gone < STRAIGHT) return { x: HOME[0], z: HOME[1] + gone, turn: 0 };
  if (gone < STRAIGHT + ARC) {
    const angle = (gone - STRAIGHT) / CORNER;
    return { x: HOME[0] + CORNER * (1 - Math.cos(angle)), z: HOME[1] + STRAIGHT + CORNER * Math.sin(angle), turn: angle };
  }
  return { x: HOME[0] + CORNER + gone - STRAIGHT - ARC, z: ROAD_Z, turn: Math.PI / 2 };
}

function createCar() {
  const car = new Group(); // it looks towards +z
  block(car, [0.78, 0.3, 1.55], COLORS.gold, [0, 0.14, 0], 0.12);
  block(car, [0.68, 0.3, 0.84], COLORS.deep, [0, 0.4, -0.1], 0.12);
  block(car, [0.62, 0.08, 0.66], COLORS.gold, [0, 0.665, -0.1], 0.04);
  const tire = new CylinderGeometry(0.17, 0.17, 0.12, 24);
  const wheels = [[-0.37, 0.48], [0.37, 0.48], [-0.37, -0.48], [0.37, -0.48]].map(([x, z]) => {
    const wheel = add(car, tire, '#0a2119', [x, 0.17, z]);
    wheel.rotation.z = Math.PI / 2;
    drum(wheel, 0.08, 0.13, COLORS.porcelain, [0, -0.065, 0], 0.08, 16);
    return wheel;
  });
  [-0.25, 0.25].forEach((x) => {
    add(car, new BoxGeometry(0.16, 0.08, 0.03), lamp('#fff6d8'), [x, 0.32, 0.775], false);
    add(car, new BoxGeometry(0.16, 0.07, 0.03), lamp(COLORS.fault), [x, 0.32, -0.775], false);
  });
  return { car, wheels };
}

export function rental() {
  const world = createWorld({
    width: 10.0, aspect: 1.35, center: [0, 1.05, 0],
    marks: { host: [-3.4, 0.2, 2.9], guest: [3.75, 0.2, 0.5] },
  });
  const { scene } = world;
  block(scene, [7.8, TOP, 5.4], COLORS.plate, [0, 0, 0], 0.09);

  /* Road, drive and trees */
  block(scene, [7.8, 0.03, 1.15], COLORS.deep, [0, TOP, ROAD_Z], 0.01);
  block(scene, [1.05, 0.031, 2.35], '#124c39', [HOME[0], TOP, -0.25], 0.01);
  for (let x = -3.4; x < 3.6; x += 0.85) block(scene, [0.42, 0.036, 0.05], COLORS.porcelain, [x, TOP, ROAD_Z], 0.005);
  [[-3.4, 0.35, 0.9], [0.25, -1.9, 1.15], [0.95, -1.15, 0.85], [3.45, 0.35, 0.8], [-0.1, 0.35, 0.7], [-3.3, 2.35, 0.65], [1.5, 2.35, 0.65]]
    .forEach(([x, z, size]) => tree(scene, [x, TOP, z], size));

  /* House of the host */
  const [hx, hz] = [-2.6, -1.35];
  block(scene, [1.45, 1.1, 1.5], COLORS.porcelain, [hx, TOP, hz], 0.04);
  const gable = new Shape().moveTo(-0.92, 0).lineTo(0.92, 0).lineTo(0, 0.78).closePath();
  const roof = add(scene, new ExtrudeGeometry(gable, { depth: 1.75, bevelEnabled: false }), COLORS.amber, [hx, TOP + 1.08, hz - 0.875]);
  roof.castShadow = true;
  block(scene, [0.34, 0.62, 0.05], COLORS.leaf, [hx + 0.35, TOP, hz + 0.75], 0.02);
  block(scene, [0.38, 0.32, 0.05], COLORS.deep, [hx - 0.3, TOP + 0.42, hz + 0.75], 0.02);
  [-0.35, 0.35].forEach((dz) => block(scene, [0.05, 0.32, 0.36], COLORS.deep, [hx + 0.725, TOP + 0.42, hz + dz], 0.02));

  /* Home of the guest */
  const [gx, gz] = [2.55, -1.25];
  block(scene, [1.4, 2.2, 1.4], COLORS.porcelain, [gx, TOP, gz], 0.06);
  block(scene, [1.52, 0.12, 1.52], COLORS.leaf, [gx, TOP + 2.2, gz], 0.04);
  for (let row = 0; row < 3; row += 1) {
    [-0.4, 0, 0.4].forEach((d, i) => {
      const color = (row + i) % 3 === 0 ? COLORS.gold : COLORS.deep;
      if (row > 0 || i !== 1) block(scene, [0.26, 0.36, 0.05], color, [gx + d, TOP + 0.34 + row * 0.62, gz + 0.7], 0.02);
      block(scene, [0.05, 0.36, 0.26], color, [gx + 0.7, TOP + 0.34 + row * 0.62, gz + d], 0.02);
    });
  }
  block(scene, [0.32, 0.6, 0.05], COLORS.leaf, [gx, TOP, gz + 0.7], 0.02);

  /* Calendar: the days of the booking are gold */
  const calendar = new Group();
  block(calendar, [2.0, 1.55, 0.14], COLORS.porcelain, [0, 0, 0], 0.06);
  block(calendar, [2.0, 0.34, 0.16], COLORS.leaf, [0, 1.23, 0], 0.06);
  for (let row = 0; row < 3; row += 1) {
    for (let day = 0; day < 5; day += 1) {
      const booked = row === 1 && day > 0 && day < 4;
      block(calendar, [0.27, 0.26, 0.06], booked ? COLORS.gold : '#bfdfd1', [-0.72 + day * 0.36, 0.14 + (2 - row) * 0.35, 0.07], 0.03);
    }
  }
  scene.add(calendar);

  /* Payment card with a tick */
  const card = new Group();
  block(card, [1.75, 1.1, 0.1], COLORS.mint, [0, 0, 0], 0.09);
  block(card, [1.75, 0.2, 0.11], COLORS.deep, [0, 0.74, 0], 0.01);
  block(card, [0.32, 0.24, 0.12], COLORS.gold, [-0.55, 0.36, 0], 0.03);
  [0, 1, 2].forEach((i) => block(card, [0.3, 0.06, 0.12], COLORS.porcelain, [-0.55 + i * 0.38, 0.14, 0], 0.01));
  const tick = new Group();
  const disc = drum(tick, 0.32, 0.12, COLORS.porcelain, [0, 0, 0]);
  disc.position.y = 0;
  disc.rotation.x = Math.PI / 2;
  const [short, longer] = [block(tick, [0.09, 0.22, 0.06], COLORS.leaf, [0, 0, 0], 0.01), block(tick, [0.09, 0.38, 0.06], COLORS.leaf, [0, 0, 0], 0.01)];
  short.position.set(-0.1, -0.04, 0.08);
  short.rotation.z = Math.PI / 4;
  longer.position.set(0.055, 0.02, 0.08);
  longer.rotation.z = -Math.PI / 4;
  tick.position.set(0.82, 1.05, 0.1);
  card.add(tick);
  scene.add(card);

  /* Notifications above both homes */
  const bells = [[hx, 2.45, hz], [gx, 2.95, gz]].map((at) => {
    const bell = new Group();
    drum(bell, 0.26, 0.3, COLORS.gold, [0, 0, 0], 0.13);
    ball(bell, 0.13, COLORS.gold, [0, 0.3, 0]);
    ball(bell, 0.075, COLORS.amber, [0, -0.03, 0]);
    bell.position.set(...at);
    scene.add(bell);
    return bell;
  });

  /* The code: eight characters, eight tiles */
  const code = new Group();
  const tiles = Array.from({ length: 8 }, (_, i) => {
    const material = paint(COLORS.deep, true);
    block(code, [0.2, 0.28, 0.08], material, [(i - 3.5) * 0.25, 0, 0], 0.03);
    return material;
  });
  scene.add(code);

  const { car, wheels } = createCar();
  scene.add(car);
  join(scene, wheels);

  const show = { calendar: world.glide(0, 0.35), card: world.glide(0, 0.35), code: world.glide(0, 0.35) };
  const typed = world.glide(0, 0.8);
  const drive = world.glide(0, 1.15);
  const [off, on] = [new Color(COLORS.deep), new Color(COLORS.mint)];
  let time = 0;

  const pop = (group, value, [x, y, z]) => {
    group.visible = value > 0.02;
    group.scale.setScalar(Math.max(value, 0.001));
    group.position.set(x, y + (1 - value) * -0.8, z);
  };

  return {
    ...world,
    get moving() { return world.moving; },
    alive: true, // floating things move a little
    setStep(step) {
      show.calendar.target = step === 0 ? 1 : 0;
      show.card.target = step === 1 ? 1 : 0;
      show.code.target = step >= 2 ? 1 : 0;
      typed.value = step >= 2 ? 0 : typed.value;
      typed.target = step >= 2 ? 1 : 0;
      drive.target = step === 2 ? 1 : 0;
    },
    tick(seconds) { time += seconds; },
    pose() {
      const float = Math.sin(time * 1.6) * 0.05;
      pop(calendar, show.calendar.value, [0.1, 1.75 + float, -1.2]);
      pop(card, show.card.value, [0.1, 1.85 + float, -1.2]);
      bells.forEach((bell, i) => {
        bell.visible = show.card.value > 0.02;
        bell.scale.setScalar(Math.max(show.card.value, 0.001));
        bell.rotation.z = Math.sin(time * 5 + i) * 0.16 * show.card.value;
      });
      const { x, z, turn } = carAt(drive.value);
      car.position.set(x, TOP + 0.03, z);
      car.rotation.y = turn;
      wheels.forEach((wheel) => { wheel.rotation.x = (drive.value * LENGTH) / 0.17; });
      pop(code, show.code.value, [x, 1.5 + float, z]);
      tiles.forEach((material, i) => material.color.lerpColors(off, on, smooth(clamp(typed.value * 8 - i))));
    },
  };
}
