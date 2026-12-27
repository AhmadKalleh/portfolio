// Replaces the saved GitHub numbers with fresh ones when the visitor gets near the section.
// If GitHub does not answer, the saved numbers stay and nothing looks broken.

const API = 'https://api.github.com/users/AhmadKalleh/repos?per_page=100';
const THIS_SITE = 'portfolio';
const TONES = { PHP: 3, 'C#': 1, 'C++': 2 }; // --tone-1 to --tone-4 in css/tokens.css

async function loadRepositories() {
  const answer = await fetch(API, { headers: { Accept: 'application/vnd.github+json' } });
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`);
  return answer.json();
}

function countLanguages(repositories) {
  const counts = new Map();
  repositories
    .filter((repo) => !repo.fork && repo.language && repo.name !== THIS_SITE)
    .forEach((repo) => counts.set(repo.language, (counts.get(repo.language) ?? 0) + 1));
  return [...counts].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]));
}

function show(section, repositories) {
  const languages = countLanguages(repositories);
  const paint = (element, name) => { element.style.setProperty('--c', `var(--tone-${TONES[name] ?? 4})`); return element; };

  section.querySelector('.language-bar').replaceChildren(...languages.map(([name, count]) => {
    const part = paint(document.createElement('span'), name);
    part.style.setProperty('--n', count);
    return part;
  }));
  section.querySelector('.languages').replaceChildren(...languages.map(([name, count]) => {
    const row = paint(document.createElement('li'), name);
    const amount = document.createElement('span');
    amount.textContent = count === 1 ? '1 repository' : `${count} repositories`;
    row.append(`${name} `, amount);
    return row;
  }));

  const lastPush = repositories.map((repo) => repo.pushed_at).sort().at(-1);
  section.querySelector('#gh-repos').textContent = repositories.length;
  section.querySelector('#gh-push').textContent = new Date(lastPush)
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function setUpGitHub(section) {
  const watcher = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    watcher.disconnect();
    try {
      const repositories = await loadRepositories();
      if (repositories.length > 0) show(section, repositories);
    } catch { /* keep the saved numbers */ }
  }, { rootMargin: '600px' });
  watcher.observe(section);
}
