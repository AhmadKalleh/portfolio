// Library: where a book is for each status of a borrow request.
// Statuses and times come from the borrows migration and BorrowRepository.php:
// 12 hours to pick the book up, 7 days to return it. Each hour and each day is one dot.

import { BoxGeometry, Color, Group, InstancedMesh, Matrix4 } from 'three';
import { COLORS, ball, block, clamp, createWorld, drum, join, lamp, mix, paint, person, smooth } from './kit.js';

const TOP = 0.18;
const SHELF_X = -3.05;
const DESK = [-0.1, 0, 0.75];
const TABLE = [2.75, 0, -1.35];
// Three places: on the shelf, on the desk, on the table of the reader. turn = lying flat.
const PLACES = [
  { at: [SHELF_X + 0.12, TOP + 1.5, 0.35], turn: 0, size: 1 },
  { at: [DESK[0], TOP + 1.12, DESK[2]], turn: 1, size: 1.5 },
  { at: [TABLE[0], TOP + 0.82, TABLE[2]], turn: 1, size: 1.5 },
];
// For each status: the place of the book, and how the hours and days look.
const STATUS = [
  { place: 1, hours: 1, days: 0, late: 0 }, // pending
  { place: 2, hours: 0, days: 1, late: 0 }, // borrowed
  { place: 0, hours: 0, days: 0, late: 0 }, // returned
  { place: 2, hours: 0, days: 1, late: 1 }, // overdue
  { place: 0, hours: 1, days: 0, late: 1 }, // cancelled
];

export function library() {
  const world = createWorld({
    width: 10.7, aspect: 1.35, center: [0, 1.32, 0], sunFrom: [8, 15, 5],
    marks: { shelf: [SHELF_X - 0.4, 3.75, 2.1], desk: [DESK[0], 0.1, 2.7], reader: [TABLE[0] + 0.35, 0.1, 0.75] },
  });
  const { scene } = world;
  block(scene, [7.6, TOP, 5.6], COLORS.plate, [0, 0, 0], 0.09);
  block(scene, [1.9, 0.03, 2.0], '#1f7a5b', [TABLE[0] - 0.15, TOP, TABLE[2] + 0.25], 0.01); // rug
  block(scene, [2.6, 0.03, 1.9], '#1f7a5b', [DESK[0], TOP, DESK[2] + 0.35], 0.01);

  /* Bookshelf with three rows of books and one free place */
  const wood = COLORS.deep;
  const [long, tall, thick] = [4.3, 2.95, 0.72];
  block(scene, [0.1, tall, long], wood, [SHELF_X - thick / 2, TOP, 0], 0.02);
  [0, 1, 2, 3].forEach((i) => block(scene, [thick, 0.1, long], wood, [SHELF_X, TOP + (i * (tall - 0.1)) / 3, 0], 0.02));
  [-1, 1].forEach((side) => block(scene, [thick, tall, 0.1], wood, [SHELF_X, TOP, (side * long) / 2], 0.02));

  const covers = [COLORS.porcelain, COLORS.leaf, COLORS.mint, COLORS.porcelain, COLORS.amber, '#9fd9c1', COLORS.leaf].map((c) => new Color(c));
  const books = [];
  for (let row = 0; row < 3; row += 1) {
    let z = -long / 2 + 0.12;
    for (let k = 0; z < long / 2 - 0.2; k += 1) {
      const thickness = 0.13 + ((k * 7 + row * 5) % 4) * 0.03;
      const height = 0.58 + ((k * 5 + row * 3) % 5) * 0.045;
      const middle = z + thickness / 2;
      const free = row === 1 && Math.abs(middle - PLACES[0].at[2]) < 0.24;
      if (!free) books.push({ thickness, height, z: middle, y: TOP + 0.1 + (row * (tall - 0.1)) / 3, color: covers[(k * 3 + row * 2) % covers.length] });
      z += thickness + 0.012;
    }
  }
  const pile = new InstancedMesh(new BoxGeometry(1, 1, 1), paint('#ffffff'), books.length);
  const matrix = new Matrix4();
  books.forEach(({ thickness, height, y, z, color }, i) => {
    matrix.makeScale(0.46, height, thickness).setPosition(SHELF_X + 0.06, y + height / 2, z);
    pile.setMatrixAt(i, matrix);
    pile.setColorAt(i, color);
  });
  pile.castShadow = true;
  pile.receiveShadow = true;
  scene.add(pile);

  /* Desk with the librarian behind it, table with the reader next to it */
  block(scene, [1.9, 0.86, 0.85], COLORS.porcelain, [DESK[0], TOP, DESK[2]], 0.08);
  block(scene, [2.06, 0.1, 1.0], COLORS.leaf, [DESK[0], TOP + 0.86, DESK[2]], 0.04);
  person(scene, COLORS.amber, [DESK[0], TOP, DESK[2] - 1.0]).scale.setScalar(1.45);
  drum(scene, 0.09, 0.6, COLORS.porcelain, [TABLE[0], TOP, TABLE[2]], 0.07);
  drum(scene, 0.62, 0.1, COLORS.porcelain, [TABLE[0], TOP + 0.6, TABLE[2]]);
  person(scene, COLORS.mint, [TABLE[0] - 0.95, TOP, TABLE[2] + 0.35]).scale.setScalar(1.45);
  drum(scene, 0.24, 0.06, COLORS.deep, [TABLE[0] + 0.55, TOP, TABLE[2] - 0.85]);
  drum(scene, 0.03, 1.75, COLORS.deep, [TABLE[0] + 0.55, TOP, TABLE[2] - 0.85], 0.03, 10);
  drum(scene, 0.34, 0.36, COLORS.gold, [TABLE[0] + 0.55, TOP + 1.7, TABLE[2] - 0.85], 0.18);
  drum(scene, 0.24, 0.3, COLORS.porcelain, [-2.3, TOP, 2.25], 0.3);
  [[0, 0.62, 0, 0.3], [0.15, 0.5, 0.12, 0.2], [-0.16, 0.52, 0.05, 0.2]].forEach(([dx, y, dz, r]) => ball(scene, r, COLORS.leaf, [-2.3 + dx, TOP + y, 2.25 + dz]));

  /* Dots: 12 hours in front of the desk, 7 days in front of the table */
  const row = (count, [x, , z], front) => Array.from({ length: count }, (_, i) => {
    const dot = ball(scene, 0.07, lamp(COLORS.deep), [x + (i - (count - 1) / 2) * 0.215, TOP + 0.1, z + front]);
    dot.castShadow = false;
    return dot;
  });
  const hours = row(12, DESK, 0.95);
  const days = row(7, [TABLE[0] - 0.15, 0, TABLE[2]], 1.0);

  /* The book */
  const cover = paint(COLORS.gold, true);
  const book = new Group();
  const inner = new Group();
  block(inner, [0.5, 0.7, 0.05], cover, [0, -0.35, -0.095], 0.02);
  block(inner, [0.5, 0.7, 0.05], cover, [0, -0.35, 0.095], 0.02);
  block(inner, [0.05, 0.7, 0.2], cover, [0.235, -0.35, 0], 0.02);
  block(inner, [0.44, 0.64, 0.15], COLORS.porcelain, [-0.01, -0.32, 0], 0.01);
  book.add(inner);
  scene.add(book);

  join(scene);

  const way = world.glide(0, 0.95);
  const lit = [world.glide(0, 0.5), world.glide(0, 0.5)];
  const late = world.glide(0, 0.45);
  const [off, on, bad, gold] = [COLORS.deep, COLORS.mint, COLORS.fault, COLORS.gold].map((c) => new Color(c));
  const shade = new Color();

  return {
    ...world,
    get moving() { return world.moving; },
    setStep(step) {
      const { place, hours: h, days: d, late: l } = STATUS[step];
      way.target = place;
      lit[0].target = h;
      lit[1].target = d;
      late.target = l;
    },
    pose() {
      const from = PLACES[Math.min(Math.floor(way.value), 1)];
      const to = PLACES[Math.min(Math.floor(way.value), 1) + 1];
      const t = clamp(way.value - Math.min(Math.floor(way.value), 1));
      const k = smooth(t);
      // The book first leaves the shelf straight, then flies in an arc.
      book.position.set(
        mix(from.at[0], to.at[0], k),
        mix(from.at[1], to.at[1], k) + Math.sin(k * Math.PI) * 0.75,
        mix(from.at[2], to.at[2], k),
      );
      book.scale.setScalar(mix(from.size, to.size, k));
      const flat = mix(from.turn, to.turn, k);
      inner.rotation.set((-Math.PI / 2) * flat, 0, flat * 0.35);
      cover.color.lerpColors(gold, bad, late.value * (way.target === 2 ? 1 : 0));

      const show = (dots, value) => dots.forEach((dot, i) => {
        const here = smooth(value * dots.length - i);
        dot.material.color.copy(off).lerp(shade.lerpColors(on, bad, late.value), here);
      });
      show(hours, lit[0].value);
      show(days, lit[1].value);
    },
  };
}
