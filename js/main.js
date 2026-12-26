// Behaviour of the page. Without this file everything is still readable;
// this only adds movement, the theme switch, the menu and the project filter.

import { setUpScenes } from './scenes.js';
import { setUpGitHub } from './github.js';

const root = document.documentElement;
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const isStill = () => reducedMotion.matches || root.dataset.motion === 'off';

const save = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* storage is blocked: the choice lasts for this visit */ }
};

// Lets the browser blend the old and the new state. Older browsers just switch.
function blend(change) {
  if (!document.startViewTransition || isStill()) { change(); return null; }
  return document.startViewTransition(change);
}

/* ───────── Theme and motion buttons ───────── */

const scenes = setUpScenes(isStill);
const themeButton = $('#theme-button');
const motionButton = $('#motion-button');

function labelButtons() {
  themeButton.setAttribute('aria-label', root.dataset.theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
  motionButton.setAttribute('aria-label', root.dataset.motion === 'off' ? 'Play background motion' : 'Pause background motion');
}

themeButton.addEventListener('click', () => {
  const next = root.dataset.theme === 'light' ? 'dark' : 'light';
  save('theme', next);
  blend(() => { root.dataset.theme = next; labelButtons(); });
});

motionButton.addEventListener('click', () => {
  root.dataset.motion = root.dataset.motion === 'off' ? 'on' : 'off';
  save('motion', root.dataset.motion);
  labelButtons();
  scenes.wake();
});

motionButton.hidden = reducedMotion.matches;
labelButtons();

/* ───────── Menu on small screens ───────── */

const nav = $('#nav');
const menuButton = $('#menu-button');

function setMenu(open) {
  nav.classList.toggle('open', open);
  menuButton.setAttribute('aria-expanded', String(open));
}

menuButton.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', (event) => { if (event.target.closest('a')) setMenu(false); });
document.addEventListener('click', (event) => { if (!event.target.closest('.bar')) setMenu(false); });
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !nav.classList.contains('open')) return;
  setMenu(false);
  menuButton.focus();
});

/* ───────── Scrolling: progress line, header and current section ───────── */

const progress = $('.progress');
const links = [...nav.querySelectorAll('a')];
const sections = links.map((link) => $(link.getAttribute('href')));
const pill = $('.nav-pill');
let waiting = false;
let tops = [];
let room = 0;
let shown = -1;

// Measuring is slow for the browser, so it happens only when the page changes size.
function measure() {
  tops = sections.map((section) => section.getBoundingClientRect().top + scrollY);
  room = root.scrollHeight - innerHeight;
  showCurrent(shown);
}

function showCurrent(current) {
  shown = current;
  links.forEach((link, i) => {
    if (i === current) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
  });
  pill.classList.toggle('on', current >= 0);
  if (current < 0) return;
  pill.style.setProperty('--x', `${links[current].offsetLeft}px`);
  pill.style.setProperty('--w', `${links[current].offsetWidth}px`);
}

function onScroll() {
  waiting = false;
  const done = room > 0 ? Math.min(scrollY / room, 1) : 0;
  progress.style.transform = `scaleX(${done})`;
  root.classList.toggle('scrolled', scrollY > 24);

  // The current section is the last one that passed the middle of the screen.
  const line = scrollY + innerHeight * 0.45;
  const current = done > 0.995 ? links.length - 1 : tops.findLastIndex((top) => top < line);
  if (current !== shown) showCurrent(current);
}

// At most one update for each drawn frame keeps scrolling smooth.
const askForUpdate = () => { if (!waiting) { waiting = true; requestAnimationFrame(onScroll); } };
addEventListener('scroll', askForUpdate, { passive: true });
new ResizeObserver(() => { measure(); askForUpdate(); }).observe(document.body);

/* ───────── Elements appear once, when they are first seen ───────── */

function countUp(element) {
  const end = Number(element.dataset.count);
  const start = performance.now();
  const length = 1400;
  element.style.minWidth = `${element.offsetWidth}px`; // the number grows without moving its neighbours
  const step = (now) => {
    const t = Math.min((now - start) / length, 1);
    const eased = 1 - (1 - t) ** 4;
    element.textContent = Math.round(end * eased).toLocaleString('en-US');
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const watcher = new IntersectionObserver((entries) => {
  entries.filter((entry) => entry.isIntersecting).forEach(({ target }) => {
    watcher.unobserve(target);
    target.classList.add('seen');
  });
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
$$('.reveal').forEach((element) => watcher.observe(element));
if (!isStill()) $$('[data-count]').forEach(countUp);

// Moving parts rest while they are off screen, so scrolling stays smooth.
const mover = new IntersectionObserver((entries) => {
  entries.forEach(({ target, isIntersecting }) => target.classList.toggle('visible', isIntersecting));
});
$$('.moving').forEach((element) => mover.observe(element));

/* ───────── Rolling words in the hero ───────── */

const words = $$('.roller > span');
let word = 0;
setInterval(() => {
  if (isStill() || document.hidden || scrollY > innerHeight) return;
  words.forEach((w) => w.classList.remove('out'));
  words[word].classList.replace('on', 'out');
  word = (word + 1) % words.length;
  words[word].classList.add('on');
}, 2600);

/* ───────── Light that follows the pointer on cards ───────── */

if (matchMedia('(hover: hover)').matches) {
  $$('.card').forEach((card) => card.addEventListener('pointermove', (event) => {
    const box = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${event.clientX - box.left}px`);
    card.style.setProperty('--my', `${event.clientY - box.top}px`);
  }, { passive: true }));
}

/* ───────── Project filter ───────── */

const filters = $$('.filter');
const projects = $$('.project');

function filterProjects(button, smooth) {
  const kind = button.dataset.filter;
  filters.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
  const apply = () => projects.forEach((card) => { card.hidden = kind !== 'all' && card.dataset.kind !== kind; });
  const count = projects.filter((card) => kind === 'all' || card.dataset.kind === kind).length;
  $('#filter-status').textContent = `${count} projects shown`;
  if (!smooth) { apply(); return; }
  // Names let the browser move each card from its old place to its new one.
  projects.forEach((card, i) => { card.classList.add('seen'); card.style.viewTransitionName = `project-${i}`; });
  const clean = () => projects.forEach((card) => { card.style.viewTransitionName = ''; });
  const moving = blend(apply);
  if (moving) moving.finished.finally(clean); else clean();
}

filters.forEach((button) => button.addEventListener('click', () => filterProjects(button, true)));

// A link such as #library also works while the filter hides that project: it shows all projects first.
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (link && link.hash.length > 1 && $(link.hash)?.hidden) filterProjects(filters[0], false);
});

/* ───────── Copy email ───────── */

const copyButton = $('#copy-email');
if (navigator.clipboard) {
  const text = copyButton.querySelector('span');
  copyButton.hidden = false;
  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText('ahmadhkalleh@gmail.com');
      text.textContent = 'Copied';
    } catch {
      text.textContent = 'Copy failed';
    }
    setTimeout(() => { text.textContent = 'Copy email'; }, 2500);
  });
}

setUpGitHub($('#github'));
