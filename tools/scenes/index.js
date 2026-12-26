// Draws all scenes with one WebGL renderer. Each scene has its own ordinary canvas;
// the renderer draws the scene, and the result is copied there. One renderer means
// one graphics context for the whole page, and a scene that is off screen costs nothing.

import { PCFShadowMap, WebGLRenderer } from 'three';
import { library } from './library.js';
import { rental } from './rental.js';
import { system } from './system.js';
import { tiers } from './tiers.js';

const SCENES = { system, library, rental, tiers };

function createRenderer() {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(1);
  renderer.setScissorTest(true);
  return renderer;
}

function draw(renderer, { world, canvas, context }) {
  const { width, height } = canvas;
  const full = renderer.domElement;
  if (full.width < width || full.height < height) {
    renderer.setSize(Math.max(full.width, width), Math.max(full.height, height), false);
  }
  renderer.setViewport(0, 0, width, height);
  renderer.setScissor(0, 0, width, height);
  renderer.render(world.scene, world.camera);
  context.globalCompositeOperation = 'copy';
  context.drawImage(full, 0, full.height - height, width, height, 0, 0, width, height);
}

// Building a scene takes a moment. Doing it while the page moves would be felt, so it waits for a rest.
let lastScroll = 0;
addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
async function rest() {
  do { await pause(60); } while (performance.now() - lastScroll < 180);
}

const SLOW = 24; // milliseconds between two pictures; 16.7 is a smooth 60 per second

// figures: [{ name, stage, canvas, marks: { name: element }, step }]
export function startScenes(figures, { isStill, onReady, onLost }) {
  const renderer = createRenderer();
  const views = [];
  let frame = 0;
  let last = 0;
  let average = 16;
  let lost = false;

  const wake = () => {
    if (frame || lost) return;
    last = performance.now();
    frame = requestAnimationFrame(loop);
  };

  function placeMarks({ world, marks, stage }) {
    const { clientWidth, clientHeight } = stage;
    Object.entries(marks).forEach(([name, element]) => {
      const [x, y] = world.place(name);
      element.style.translate = `${((x - parseFloat(element.style.left)) / 100) * clientWidth}px ${((y - parseFloat(element.style.top)) / 100) * clientHeight}px`;
    });
  }

  function loop(now) {
    frame = 0;
    const gap = now - last;
    const seconds = Math.min(gap / 1000, 0.05);
    last = now;
    if (gap > 4) average += (Math.min(gap, 100) - average) * 0.06;
    // On a slow computer scrolling comes first: the drawings stand still until the page rests.
    if (average > SLOW && now - lastScroll < 150) { setTimeout(wake, 170); return; }
    let again = false;
    views.filter((view) => view.visible).forEach((view) => {
      const { world } = view;
      const still = isStill();
      const turned = world.yaw.moving || world.lift.moving;
      const moving = world.moving;
      if (still) world.finishAll(); else world.glideAll(seconds);
      if (world.alive && !still) world.tick(seconds);
      if (!moving && !view.dirty && (still || !world.alive)) return;
      if (turned || view.dirty) { world.look(); placeMarks(view); }
      world.pose();
      draw(renderer, view);
      view.dirty = false;
      again ||= world.moving || (world.alive && !still);
    });
    if (again) wake();
  }

  function fit(view) {
    const { width, height } = view.stage.getBoundingClientRect();
    if (!width) return;
    const sharp = Math.min(Math.max(devicePixelRatio, 1.5), 2);
    view.canvas.width = Math.round(width * sharp);
    view.canvas.height = Math.round(height * sharp);
    view.dirty = true;
  }

  const sizes = new ResizeObserver((entries) => {
    entries.forEach(({ target }) => fit(views.find((view) => view.stage === target)));
    wake();
  });
  const eyes = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
    const view = views.find((v) => v.stage === target);
    view.visible = isIntersecting;
    if (isIntersecting) { view.dirty = true; wake(); }
  }), { rootMargin: '80px' });
  // At the first good look the drawing swings a little and comes back, so it is clear that it is 3D.
  const hello = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
    if (!isIntersecting) return;
    hello.unobserve(target);
    if (!isStill()) { views.find((v) => v.stage === target).world.yaw.speed = -2.4; wake(); }
  }), { threshold: 0.75 });

  // One scene after the other, each in small parts: build it, prepare the graphics card, draw it once.
  async function prepare(figure) {
    await rest();
    const world = SCENES[figure.name]();
    const view = { ...figure, world, context: figure.canvas.getContext('2d'), visible: false, dirty: true };
    await rest();
    await renderer.compileAsync(world.scene, world.camera);
    await rest();
    if (lost) return;
    world.setStep(figure.step);
    world.finishAll();
    world.pose();
    fit(view);
    if (view.canvas.width) draw(renderer, view);
    views.push(view);
    sizes.observe(view.stage);
    eyes.observe(view.stage);
    onReady(figure);
    // It turns only after the picture under it has faded out; before that, two drawings would show.
    setTimeout(() => {
      if (lost) return;
      followPointer(view, wake);
      hello.observe(view.stage);
    }, 650);
  }

  (async () => {
    const waiting = [...figures];
    while (waiting.length && !lost) {
      // The drawing that is nearest to the visitor comes first.
      const far = ({ stage }) => { const box = stage.getBoundingClientRect(); return Math.abs(box.top + box.height / 2 - innerHeight / 2); };
      waiting.sort((a, b) => far(a) - far(b));
      await prepare(waiting.shift());
    }
  })();

  renderer.domElement.addEventListener('webglcontextlost', () => {
    lost = true;
    cancelAnimationFrame(frame);
    [sizes, eyes, hello].forEach((observer) => observer.disconnect());
    onLost();
  }, { once: true });

  return {
    setStep(name, step) {
      const view = views.find((v) => v.name === name);
      view.world.setStep(step);
      view.dirty = true;
      wake();
    },
    wake,
  };
}

// The scene turns a little towards the mouse, and further when it is dragged.
// On a touch screen a sideways drag turns it; an up or down drag still scrolls the page.
function followPointer({ stage, world }, wake) {
  let start = null;
  const turn = (yaw, lift) => { world.yaw.target = yaw; world.lift.target = lift; wake(); };
  stage.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' && !start) return;
    const box = stage.getBoundingClientRect();
    if (start) {
      turn(clampTurn((start.x - event.clientX) / 260, 0.75), clampTurn((event.clientY - start.y) / 420, 0.22));
    } else {
      turn(-((event.clientX - box.left) / box.width - 0.5) * 0.16, ((event.clientY - box.top) / box.height - 0.5) * 0.1);
    }
  });
  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    start = { x: event.clientX, y: event.clientY };
    stage.setPointerCapture(event.pointerId);
  });
  const release = () => { start = null; turn(0, 0); };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => stage.addEventListener(type, release));
}
const clampTurn = (value, limit) => Math.max(-limit, Math.min(limit, value));

// Used by tools/stills.mjs: one picture of one step, and where its labels belong.
export function renderStill(name, step, width) {
  const world = SCENES[name]();
  world.setStep(step);
  world.finishAll();
  world.pose();
  const { left, right, top, bottom } = world.camera;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((width * (top - bottom)) / (right - left));
  draw(createRenderer(), { world, canvas, context: canvas.getContext('2d') });
  return {
    picture: canvas.toDataURL('image/webp', 0.86),
    height: canvas.height,
    marks: Object.fromEntries(world.markNames.map((mark) => [mark, world.place(mark).map((n) => Math.round(n * 10) / 10)])),
  };
}
