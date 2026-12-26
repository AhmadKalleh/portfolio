// E-Commerce platform: requests go through Nginx to three servers, then to the data.
// The shares come from performance/k6/failover-result.txt in the project repository.
// The waiting messages come from HoldingMessagePublisher.php and RelayHeldMessages.php.

import {
  BoxGeometry, BufferGeometry, Color, Group, InstancedMesh, LineDashedMaterial, LineSegments, Matrix4, Plane, Vector3,
} from 'three';
import { COLORS, add, block, clamp, createWorld, drum, join, lamp, mix, paint, smooth } from './kit.js';

const TOP = 0.16; // height of the plates
const SERVERS = [2.3, 0, -2.3].map((z) => ({ x: 3.3, z }));
const SERVER = [1.2, 1.5, 1.2];
const DATA_X = 6.9;
const PRIMARY = [DATA_X, TOP + 0.95, 1.25];
const BROKER = [DATA_X, TOP + 0.75, -1.65];
const HELD = 5;

const SHARES = [[34, 33, 33], [50, 0, 50], [39, 21, 40], [34, 33, 33]];

/* ───────── Requests on the lines ───────── */

const SPEED = 1.5;
const GAP = 0.55;
const START = [-2.8, 0];
const NGINX = [-0.9, 0];
const roadTo = ({ x, z }) => (z === 0 ? [NGINX, [x, 0]] : [NGINX, [1.5, 0], [1.5, z], [x, z]]);
const lengthOf = (road) => road.slice(1).reduce((sum, [x, z], i) => sum + Math.abs(x - road[i][0]) + Math.abs(z - road[i][1]), 0);

function pointOn(road, distance) {
  let left = distance;
  for (let i = 1; i < road.length; i += 1) {
    const [x0, z0] = road[i - 1];
    const [x1, z1] = road[i];
    const part = Math.abs(x1 - x0) + Math.abs(z1 - z0);
    if (left <= part) return [mix(x0, x1, part ? left / part : 0), mix(z0, z1, part ? left / part : 0)];
    left -= part;
  }
  return road.at(-1);
}

class Traffic {
  constructor() { this.shares = SHARES[0]; this.credit = [0, 0, 0]; this.list = []; this.wait = 0; }

  // Weighted turns: over time each server gets exactly its share.
  pick() {
    this.credit = this.credit.map((c, i) => c + this.shares[i]);
    const best = this.credit.indexOf(Math.max(...this.credit));
    this.credit[best] -= 100;
    return best;
  }

  setShares(shares) {
    this.shares = shares;
    this.credit = [0, 0, 0];
    // Requests on their way to a stopped server turn back and go to another one.
    this.list.filter((p) => !p.query && shares[p.server] === 0).forEach((p) => {
      const here = pointOn(p.road, p.gone);
      p.server = this.pick();
      p.road = [here, ...roadTo(SERVERS[p.server])];
      p.gone = 0;
    });
  }

  step(seconds) {
    this.wait -= seconds;
    if (this.wait <= 0) {
      const server = this.pick();
      this.list.push({ server, road: [START, ...roadTo(SERVERS[server])], gone: 0, query: false });
      this.wait += GAP;
    }
    this.list = this.list.filter((p) => {
      p.gone += SPEED * seconds;
      if (p.gone < lengthOf(p.road)) return true;
      if (p.query) return false;
      const { x, z } = SERVERS[p.server];
      Object.assign(p, { query: true, road: [[x, z], [6.1, z]], gone: 0 });
      return true;
    });
  }
}

/* ───────── Scene ───────── */

export function system() {
  const world = createWorld({
    width: 12.7, aspect: 1.6, center: [3.75, 0.15, -0.6],
    marks: {
      requests: [-2.8, 1.0, 0], nginx: [-0.9, 1.35, 0],
      server1: [3.3, 2.6, 2.3], server2: [3.3, 2.6, 0], server3: [3.3, 2.6, -2.3],
      redis: [6.9, 0.2, 3.95], primary: [7.9, 0.2, 1.75], rabbit: [7.9, 0.2, -1.3], inventory: [6.9, 2.05, -4.0],
    },
  });
  const { scene } = world;

  /* Ground, lines and the parts that never change */
  [[3.3, 0, 1.95, 6.95], [DATA_X, 0.48, 1.85, 6.0], [DATA_X, -4.0, 1.55, 1.55]]
    .forEach(([x, z, w, d]) => block(scene, [w, TOP, d], COLORS.plate, [x, 0, z], 0.07));
  const wire = paint('#2a7d60');
  [
    [[-2.8, 0, 0], [2.35, 0, 0]], [[1.5, 2.3, 0], [1.5, -2.3, 0]], [[1.5, 2.3, 0], [2.35, 2.3, 0]], [[1.5, -2.3, 0], [2.35, -2.3, 0]],
    [[4.25, 2.3, 0], [6, 2.3, 0]], [[4.25, 0, 0], [6, 0, 0]], [[4.25, -2.3, 0], [6, -2.3, 0]],
    [[5.1, 2.3, 0], [5.1, -4, 0]], [[5.1, -4, 0], [6.15, -4, 0]],
    [[2.4, 2.3, TOP], [4.2, 2.3, TOP]], [[2.4, 0, TOP], [4.2, 0, TOP]], [[2.4, -2.3, TOP], [4.2, -2.3, TOP]],
  ].forEach(([[x0, z0, y], [x1, z1]]) => {
    add(scene, new BoxGeometry(Math.abs(x1 - x0) + 0.07, 0.03, Math.abs(z1 - z0) + 0.07), wire, [(x0 + x1) / 2, y + 0.012, (z0 + z1) / 2], false);
  });

  block(scene, [1.05, 0.16, 1.05], COLORS.plate, [-2.8, 0, 0], 0.07);
  drum(scene, 0.34, 0.12, COLORS.mint, [-2.8, 0.16, 0]);
  block(scene, [1.3, 0.62, 1.3], COLORS.porcelain, [-0.9, 0, 0], 0.09);
  block(scene, [0.92, 0.06, 0.92], COLORS.mint, [-0.9, 0.62, 0], 0.03);

  [[2.7, 0.45], [1.25, 0.95], [-0.2, 0.95]].forEach(([z, h]) => {
    drum(scene, 0.52, h, COLORS.gold, [DATA_X, TOP, z]);
    if (h > 0.6) [1, 2].forEach((i) => drum(scene, 0.528, 0.04, COLORS.amber, [DATA_X, TOP + (h * i) / 3 - 0.02, z]));
  });
  block(scene, [0.98, 0.95, 0.98], COLORS.porcelain, [DATA_X, TOP, -4.0], 0.08);
  block(scene, [0.6, 0.05, 0.6], COLORS.leaf, [DATA_X, TOP + 0.95, -4.0], 0.02);

  /* Servers: racks with four units and a light on each */
  const floor = [new Plane(new Vector3(0, 1, 0), -TOP)];
  const racks = SERVERS.map(({ x, z }, i) => {
    const group = new Group();
    const own = i === 1; // server 2 changes colour and sinks
    const body = own ? paint(COLORS.porcelain, true) : paint(COLORS.porcelain);
    const slot = own ? paint(COLORS.deep, true) : paint(COLORS.deep);
    const light = lamp(COLORS.mint);
    if (own) [body, slot, light].forEach((m) => { m.clippingPlanes = floor; m.clipShadows = true; });
    block(group, SERVER, body, [x, TOP, z], 0.08);
    const unit = SERVER[1] / 4;
    for (let k = 0; k < 4; k += 1) {
      const y = TOP + unit * k + 0.1;
      block(group, [0.86, 0.17, 0.03], slot, [x, y, z + SERVER[2] / 2], 0.01);
      add(group, new BoxGeometry(0.16, 0.06, 0.02), light, [x - 0.28, y + 0.085, z + SERVER[2] / 2 + 0.02], false);
      block(group, [0.03, 0.17, 0.86], slot, [x + SERVER[0] / 2, y, z], 0.01);
    }
    scene.add(group);
    return { group, body, slot, light };
  });

  /* Dashed outline of the place that server 2 left */
  const s = SERVERS[1];
  const [x0, x1, z0, z1, high] = [s.x - 0.6, s.x + 0.6, s.z - 0.6, s.z + 0.6, TOP + SERVER[1]];
  const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const edges = corners.flatMap(([x, z], i) => {
    const [nx, nz] = corners[(i + 1) % 4];
    const side = [new Vector3(x, high, z), new Vector3(nx, high, nz)];
    return i === 0 ? side : [...side, new Vector3(x, high, z), new Vector3(x, high - 1.02, z)];
  });
  const ghost = new LineSegments(
    new BufferGeometry().setFromPoints(edges),
    new LineDashedMaterial({ color: COLORS.fault, dashSize: 0.09, gapSize: 0.07, transparent: true }),
  );
  ghost.computeLineDistances();
  scene.add(ghost);

  /* RabbitMQ, and the messages that wait in MySQL while it is down */
  const brokerPaint = paint(COLORS.porcelain, true);
  const brokerTop = paint(COLORS.amber, true);
  const broker = new Group();
  block(broker, [0.98, 0.75, 0.98], brokerPaint, [DATA_X, TOP, -1.65], 0.08);
  [-0.26, 0, 0.26].forEach((dz) => block(broker, [0.66, 0.07, 0.16], brokerTop, [DATA_X, TOP + 0.75, -1.65 + dz], 0.02));
  scene.add(broker);

  const letters = Array.from({ length: HELD }, (_, i) => {
    const letter = new Group();
    block(letter, [0.58, 0.13, 0.42], COLORS.porcelain, [0, 0, 0], 0.03);
    block(letter, [0.12, 0.14, 0.12], COLORS.amber, [0, 0, 0], 0.02);
    scene.add(letter);
    return { letter, home: [PRIMARY[0], PRIMARY[1] + 0.02 + i * 0.16, PRIMARY[2]] };
  });

  /* Requests (mint) and queries (gold) */
  const small = new BoxGeometry(0.22, 0.22, 0.22);
  const [requests, queries] = [COLORS.mint, COLORS.gold].map((color) => {
    const mesh = new InstancedMesh(small, paint(color), 30);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });

  join(scene);

  const traffic = new Traffic();
  for (let i = 0; i < 130; i += 1) traffic.step(0.05); // the first picture already shows traffic
  const matrix = new Matrix4();
  const sunk = world.glide(0, 0.45);
  const down = world.glide(0, 0.4);
  const held = world.glide(0, 1.1);
  let relaying = false;

  const [good, bad] = [new Color(COLORS.porcelain), new Color(COLORS.fault)];
  const dark = [new Color(COLORS.deep), new Color(COLORS.faultDark)];
  const lights = [new Color(COLORS.mint), new Color(COLORS.faultDark)];
  const ambers = [new Color(COLORS.amber), new Color(COLORS.faultDark)];

  return {
    ...world,
    get moving() { return world.moving; },
    alive: true, // requests keep moving while the scene is on the screen
    setStep(step) {
      traffic.setShares(SHARES[step]);
      sunk.target = step === 1 ? 1 : 0;
      down.target = step === 3 ? 1 : 0;
      relaying = step !== 3; // back up again: the waiting messages go to RabbitMQ, oldest first
      held.target = step === 3 ? HELD : 0;
    },
    tick(seconds) { traffic.step(seconds); },
    pose() {
      const { group, body, slot, light } = racks[1];
      group.position.y = -1.02 * sunk.value;
      body.color.lerpColors(good, bad, sunk.value);
      slot.color.lerpColors(...dark, sunk.value);
      light.color.lerpColors(...lights, sunk.value);
      ghost.visible = sunk.value > 0.01;
      ghost.material.opacity = sunk.value;

      broker.position.y = -0.4 * down.value;
      brokerPaint.color.lerpColors(good, bad, down.value);
      brokerTop.color.lerpColors(...ambers, down.value);

      letters.forEach(({ letter, home }, i) => {
        const order = relaying ? HELD - 1 - i : i;
        const t = relaying ? 1 - clamp(HELD - held.value - (HELD - 1 - order)) : clamp(held.value - order);
        const from = relaying ? BROKER : [SERVERS[0].x + 0.9, 0.5, SERVERS[0].z - 0.4];
        const k = smooth(t);
        letter.visible = t > 0.02;
        letter.position.set(mix(from[0], home[0], k), mix(from[1], home[1], k) + Math.sin(k * Math.PI) * 0.7, mix(from[2], home[2], k));
        letter.scale.setScalar(smooth(t * 5));
      });

      const put = (mesh, list) => {
        list.forEach((p, i) => {
          const [x, z] = pointOn(p.road, p.gone);
          const y = p.query || x > 2.35 ? TOP + 0.14 : 0.14;
          mesh.setMatrixAt(i, matrix.makeTranslation(x, y, z));
        });
        mesh.count = list.length;
        mesh.instanceMatrix.needsUpdate = true;
      };
      put(requests, traffic.list.filter((p) => !p.query));
      put(queries, traffic.list.filter((p) => p.query));
    },
  };
}
