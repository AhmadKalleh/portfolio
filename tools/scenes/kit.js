// Shared parts of every scene: colours, shapes, light, camera and soft movement.
// Axes: x runs down-right on the screen, z runs down-left, y runs up.

import {
  AmbientLight, BoxGeometry, Color, CylinderGeometry, DirectionalLight, Group, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, OrthographicCamera, Scene, SphereGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const COLORS = {
  plate: '#17634a', deep: '#0d3d2d', porcelain: '#eaf6f0', mint: '#43e0a4', leaf: '#2c9d73',
  gold: '#f5c65d', amber: '#d99a2b', fault: '#ff6b6b', faultDark: '#8e2f33',
};

const YAW = Math.PI / 4;
const PITCH = Math.atan(Math.SQRT1_2); // the isometric angle

/* ───────── Soft movement ───────── */

// A number that glides to its target: slow start, slow end, no bouncing.
export class Glide {
  constructor(value, time = 0.4) {
    this.value = value;
    this.target = value;
    this.time = time;
    this.speed = 0;
  }

  get moving() { return this.value !== this.target || this.speed !== 0; }

  finish() { this.value = this.target; this.speed = 0; }

  step(seconds) {
    if (!this.moving) return;
    const omega = 2 / this.time;
    const x = omega * seconds;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const gap = this.value - this.target;
    const pull = (this.speed + omega * gap) * seconds;
    this.speed = (this.speed - omega * pull) * decay;
    this.value = this.target + (gap + pull) * decay;
    if (Math.abs(this.value - this.target) < 0.0004 && Math.abs(this.speed) < 0.004) this.finish();
  }
}

export const clamp = (x, low = 0, high = 1) => Math.min(Math.max(x, low), high);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { const c = clamp(t); return c * c * (3 - 2 * c); };

/* ───────── Shapes ───────── */

const materials = new Map();
// Same colour, same material: fewer objects for the graphics card.
export function paint(color, own = false) {
  if (own) return new MeshLambertMaterial({ color });
  if (!materials.has(color)) materials.set(color, new MeshLambertMaterial({ color }));
  return materials.get(color);
}
export const lamp = (color) => new MeshBasicMaterial({ color });

export function add(parent, geometry, material, [x, y, z], shadow = true) {
  const mesh = new Mesh(geometry, typeof material === 'string' ? paint(material) : material);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// position is the middle of the bottom face, so things stand on the ground easily.
export function block(parent, [w, h, d], material, [x, y, z], round = 0.06) {
  const geometry = round > 0
    ? new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2.01, h / 2.01, d / 2.01))
    : new BoxGeometry(w, h, d);
  return add(parent, geometry, material, [x, y + h / 2, z]);
}

export function drum(parent, r, h, material, [x, y, z], top = r, sides = 40) {
  return add(parent, new CylinderGeometry(top, r, h, sides), material, [x, y + h / 2, z]);
}

export const ball = (parent, r, material, at) => add(parent, new SphereGeometry(r, 24, 16), material, at);

// A small figure, like a pawn on a board.
export function person(parent, color, at) {
  const group = new Group();
  group.position.set(...at);
  drum(group, 0.2, 0.56, color, [0, 0, 0], 0.11, 24);
  ball(group, 0.17, COLORS.porcelain, [0, 0.7, 0]);
  parent.add(group);
  return group;
}

export function tree(parent, [x, y, z], size = 1) {
  drum(parent, 0.05 * size, 0.3 * size, COLORS.amber, [x, y, z], 0.05 * size, 10);
  drum(parent, 0.34 * size, 0.62 * size, COLORS.leaf, [x, y + 0.24 * size, z], 0.06 * size, 20);
  drum(parent, 0.26 * size, 0.5 * size, COLORS.leaf, [x, y + 0.58 * size, z], 0.02 * size, 20);
}

// Joins the shapes of one group that share a material into one shape. A scene has more than a hundred
// small parts; joined, the graphics card gets about twenty orders for each picture instead.
// keep: shapes that move on their own.
export function join(group, keep = []) {
  const sets = new Map();
  [...group.children].forEach((child) => {
    if (keep.includes(child)) return;
    if (child.isGroup) { join(child, keep); return; }
    if (!child.isMesh || child.isInstancedMesh || child.children.length) return;
    const key = `${child.material.uuid} ${child.castShadow}`;
    sets.set(key, [...(sets.get(key) ?? []), child]);
  });
  sets.forEach((meshes) => {
    if (meshes.length < 2) return;
    const shapes = meshes.map((mesh) => {
      mesh.updateMatrix();
      const shape = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      shape.deleteAttribute('uv');
      return shape.applyMatrix4(mesh.matrix);
    });
    add(group, mergeGeometries(shapes), meshes[0].material, [0, 0, 0], meshes[0].castShadow);
    group.remove(...meshes);
  });
}

/* ───────── World: scene, light, camera ───────── */

// view.width is how many units fit in the picture; view.center is the point in its middle.
export function createWorld({ width, aspect, center, marks, pitch = PITCH, sunFrom = [-5, 15, 9] }) {
  const scene = new Scene();
  const middle = new Vector3(...center);
  const height = width / aspect;
  const camera = new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 1, 90);

  // The soft light is green, so shaded sides stay emerald and never turn grey.
  scene.add(new AmbientLight(new Color('#86bfaa'), 1.7));
  const sun = new DirectionalLight('#fffaf0', 2.5);
  sun.position.set(...sunFrom).add(middle);
  sun.target.position.copy(middle);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  const reach = width * 0.62;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 50 });
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  const rim = new DirectionalLight('#d9fff1', 0.75);
  rim.position.set(10, 4, -6).add(middle);
  rim.target.position.copy(middle);
  scene.add(sun, sun.target, rim, rim.target);

  const glides = [];
  const glide = (value, time) => { const g = new Glide(value, time); glides.push(g); return g; };
  const yaw = glide(0, 0.5);
  const lift = glide(0, 0.5);
  const points = Object.fromEntries(Object.entries(marks).map(([name, at]) => [name, new Vector3(...at)]));
  const spot = new Vector3();

  function look() {
    camera.position.set(
      Math.cos(pitch + lift.value) * Math.sin(YAW + yaw.value),
      Math.sin(pitch + lift.value),
      Math.cos(pitch + lift.value) * Math.cos(YAW + yaw.value),
    ).multiplyScalar(40).add(middle);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
  }
  look();

  return {
    scene, camera, yaw, lift, look, glide,
    get moving() { return glides.some((g) => g.moving); },
    glideAll(seconds) { glides.forEach((g) => g.step(seconds)); },
    finishAll() { glides.forEach((g) => g.finish()); },
    // Where a label belongs on the picture, in percent.
    place(name) {
      spot.copy(points[name]).project(camera);
      return [(spot.x + 1) * 50, (1 - spot.y) * 50];
    },
    markNames: Object.keys(marks),
  };
}
