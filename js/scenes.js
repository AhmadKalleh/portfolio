// The project drawings. Each one has step buttons.
// Every step has a picture (assets/scenes), so the drawings work everywhere.
// On larger screens the picture is replaced by the live 3D scene (scenes3d.js, built from tools/scenes).

const NEAR = '1000px'; // the 3D file is fetched when the visitor gets this close

function canRun3D() {
  if (!matchMedia('(min-width: 768px)').matches) return false;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (navigator.connection?.saveData) return false;
  // Asks for real graphics hardware: without it, pictures are smoother than slow 3D.
  const test = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  test?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(test);
}

function setUpFigure(element) {
  const figure = {
    name: element.dataset.scene,
    stage: element.querySelector('.stage'),
    marks: Object.fromEntries([...element.querySelectorAll('.mark')].map((mark) => [mark.dataset.mark, mark])),
    step: 0,
    live: null, // the running 3D scene, once it is ready
  };
  const buttons = [...element.querySelectorAll('.step')];
  const texts = [...element.querySelectorAll('.step-texts p')];
  const values = [...element.querySelectorAll('[data-values]')];
  const spoken = document.createElement('p'); // read aloud by screen readers when the step changes
  spoken.className = 'sr-only';
  spoken.setAttribute('aria-live', 'polite');
  element.append(spoken);

  async function showPicture(step) {
    const old = figure.stage.querySelector('img:not(.coming)');
    const next = old.cloneNode();
    next.src = `assets/scenes/${figure.name}-${step}.webp`;
    next.loading = 'eager';
    next.classList.add('coming');
    old.after(next);
    try { await next.decode(); } catch { next.remove(); return; }
    if (figure.step !== step) { next.remove(); return; } // the visitor already chose another step
    next.classList.remove('coming');
    setTimeout(() => old.remove(), 400);
  }

  function choose(step) {
    if (step === figure.step) return;
    figure.step = step;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === step)));
    texts.forEach((text, i) => text.classList.toggle('on', i === step));
    values.forEach((value) => {
      value.textContent = value.dataset.values.split(';')[step];
      value.classList.toggle('bad', value.textContent === 'stopped');
    });
    spoken.textContent = texts[step].textContent;
    if (figure.live) figure.live.setStep(figure.name, step); else showPicture(step);
  }
  buttons.forEach((button, i) => button.addEventListener('click', () => choose(i)));
  figure.showPicture = showPicture;
  return figure;
}

export function setUpScenes(isStill) {
  const figures = [...document.querySelectorAll('.scene')].map(setUpFigure);
  let live = null;

  async function start() {
    const { startScenes } = await import('./scenes3d.js');
    figures.forEach((figure) => {
      figure.canvas = document.createElement('canvas');
      figure.canvas.setAttribute('aria-hidden', 'true');
      figure.stage.querySelector('img').after(figure.canvas);
    });
    live = startScenes(figures, {
      isStill,
      onReady: (figure) => { figure.live = live; figure.stage.classList.add('live'); },
      onLost: () => figures.forEach((figure) => { // the graphics card gave up: back to pictures
        figure.live = null;
        figure.stage.classList.remove('live');
        figure.canvas.remove();
        Object.values(figure.marks).forEach((mark) => { mark.style.translate = ''; });
        figure.showPicture(figure.step);
      }),
    });
  }

  const watcher = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watcher.disconnect();
    if (canRun3D()) start().catch(() => { /* the pictures stay */ });
  }, { rootMargin: NEAR });
  figures.forEach(({ stage }) => watcher.observe(stage));

  // main.js calls this after the motion button is pressed.
  return { wake: () => live?.wake() };
}
