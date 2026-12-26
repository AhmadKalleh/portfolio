// "What happens when a server stops?"
// Numbers: performance/k6/failover-result.txt in the E-Commerce repository.

const PHASES = {
  before: {
    shares: [34, 33, 33],
    status: 'All three servers are running. Nginx gives each one about a third of the requests.',
  },
  during: {
    shares: [50, 0, 50],
    status: 'Server 2 is stopped. Nginx sends its requests to servers 1 and 3, and none of them fail.',
  },
  after: {
    shares: [39, 21, 40],
    status: 'Server 2 is running again. It takes a smaller share, 21%, because its container needed time to boot.',
  },
};

export function setUpReplay(figure) {
  const button = figure.querySelector('button');
  const status = figure.querySelector('.replay-status');
  const servers = [...figure.querySelectorAll('.server')];
  const stateOf2 = servers[1].querySelector('em');

  button.addEventListener('click', () => {
    // before -> during -> after -> during -> ...
    const phase = figure.dataset.phase === 'during' ? 'after' : 'during';
    const stopped = phase === 'during';
    figure.dataset.phase = phase;
    servers.forEach((server, i) => {
      const share = PHASES[phase].shares[i];
      server.style.setProperty('--share', share);
      server.querySelector('strong').textContent = `${share}%`;
    });
    stateOf2.textContent = stopped ? ', stopped' : '';
    button.textContent = stopped ? 'Start server 2' : 'Stop server 2';
    status.textContent = PHASES[phase].status;
  });
}
