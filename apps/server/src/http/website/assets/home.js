const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

climb();
followMatch();

/** The ranks as a game. The rules are those of `barsAfter` in packages/shared/src/ranks.ts. */
function climb() {
  const { rungs, streakFrom, streakBonus, upsetBonus, slots, safeBelow, intro } = JSON.parse(document.querySelector('#climb-game').textContent);
  const stage = document.querySelector('.climb');
  const deck = document.querySelector('.deck');
  const columns = [...stage.querySelectorAll('li')];
  const told = deck.querySelector('p');
  const above = deck.querySelector('input');
  const top = rungs.at(-1).floor;
  let bars = 0;
  let streak = 0;
  /** Goes up with every press, so whatever was playing by itself knows it has to stop. */
  let turn = 0;

  const rungOf = (at) => rungs.findLast((rung) => at >= rung.floor);

  function animate(element, frames, duration, easing = 'cubic-bezier(.2,.8,.3,1)') {
    if (!calm) element.animate(frames, { duration, easing });
  }

  function burst(badge, pieces) {
    if (calm) return;
    for (let i = 0; i < pieces; i++) {
      const piece = badge.appendChild(document.createElement('i'));
      const angle = (i / pieces) * 2 * Math.PI + Math.random() * 0.3;
      const flight = piece.animate(
        [
          { transform: `rotate(${angle}rad) translateX(40px) scale(1.5)`, opacity: 1 },
          { transform: `rotate(${angle}rad) translateX(${130 + Math.random() * 190}px) scale(.4)`, opacity: 0 },
        ],
        { duration: 600 + Math.random() * 350, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' },
      );
      flight.onfinish = () => piece.remove();
    }
  }

  function moveTo(next) {
    const before = bars;
    bars = next;
    const [old, rung] = [rungOf(before), rungOf(bars)];
    const up = bars > before;
    const at = columns.findIndex((column) => column.dataset.level === rung.level);
    const column = columns[at];
    columns.forEach((other, i) => {
      other.classList.toggle('open', i === at);
      other.classList.toggle('ahead', i > at);
      if (i === at) other.querySelector('button').setAttribute('aria-current', 'true');
      else other.querySelector('button').removeAttribute('aria-current');
    });

    const icon = column.querySelector('.badge img');
    const name = column.querySelector('h3');
    const row = column.querySelector('.bars');
    const filled = rung.floor === top ? rung.size : bars - rung.floor;
    const left = rung.size - filled;
    const above = rungs[rungs.indexOf(rung) + 1];
    column.querySelector('.pan p').textContent = above
      ? `${left} ${left === 1 ? 'win' : 'wins'} to ${above.label}`
      : `You are one of the best ${slots} players`;
    if (name.textContent !== rung.label.replace(' ', '')) {
      icon.src = rung.icon;
      name.replaceChildren(...rung.label.split(' ').map((word) => Object.assign(document.createElement('span'), { textContent: word })));
      row.replaceChildren(...Array.from({ length: rung.size }, () => document.createElement('i')));
      // Drawn empty once, so the bars are seen filling.
      void row.offsetWidth;
    }
    [...row.children].forEach((bar, i) => bar.classList.toggle('full', i < filled));

    if (rung !== old && up) {
      animate(
        column.querySelector('.flash'),
        [
          { transform: 'translateX(-140px)', opacity: 0.85 },
          { transform: `translateX(${stage.clientWidth}px)`, opacity: 0.1 },
        ],
        520,
        'ease-in',
      );
      animate(icon, [{ transform: 'scale(.45)', opacity: 0 }, { transform: 'scale(1.16)', opacity: 1, offset: 0.55 }, { transform: 'none' }], 560);
      animate(
        name,
        [
          { transform: 'translateX(-26px)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        380,
      );
      burst(column.querySelector('.badge'), rung.level === old.level ? 14 : 34);
    } else if (up) {
      animate(icon, [{ transform: 'none' }, { transform: 'scale(1.07)' }, { transform: 'none' }], 260);
    } else if (bars < before) {
      animate(
        icon,
        [{ transform: 'none' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(7px)' }, { transform: 'none' }],
        240,
        'linear',
      );
    }
  }

  /** Plays one match and says why the bars moved. */
  function play(won) {
    const outranked = above.checked;
    const before = bars;
    const old = rungOf(before);
    let why;
    if (won) {
      streak++;
      const hot = streak >= streakFrom ? streakBonus : 0;
      const upset = outranked ? upsetBonus : 0;
      const gain = 1 + hot + upset;
      moveTo(Math.min(top, bars + gain));
      if (before === top) why = `Still one of the best ${slots}.`;
      else if (gain === 1) why = 'One bar for the win.';
      else
        why = `${gain} bars: one for the win${hot ? `, ${hot} for ${streak} wins in a row` : ''}${upset ? `, ${upset} for beating a higher level` : ''}.`;
    } else {
      streak = 0;
      if (outranked) why = 'Losing to a higher level costs nothing.';
      else if (bars < safeBelow) why = 'Nothing is lost in Bronze.';
      else why = 'One bar lost.';
      moveTo(outranked || bars < safeBelow ? bars : Math.max(0, bars - 1));
    }
    const now = rungOf(bars);
    return now === old ? why : `${bars > before ? 'Up' : 'Down'} to ${now.label}. ${why}`;
  }

  async function playTen() {
    const mine = ++turn;
    const start = rungOf(bars);
    let wins = 0;
    streak = 0;
    for (let match = 1; match <= 10; match++) {
      const won = Math.random() < 0.68;
      if (won) wins++;
      play(won);
      told.textContent = `Match ${match} of 10: ${won ? 'won' : 'lost'}`;
      await wait(calm ? 120 : 480);
      if (mine !== turn) return;
    }
    const end = rungOf(bars);
    told.textContent = `${wins} won, ${10 - wins} lost. ${end === start ? `You are still ${end.label}.` : `From ${start.label} to ${end.label}.`}`;
  }

  const press = (won) => () => {
    turn++;
    told.textContent = play(won);
  };
  deck.querySelector('.win').onclick = press(true);
  deck.querySelector('.lose').onclick = press(false);
  deck.querySelector('.ten').onclick = playTen;
  for (const column of columns) {
    column.querySelector('button').onclick = () => {
      turn++;
      streak = 0;
      const start = rungs.find((rung) => rung.level === column.dataset.level);
      moveTo(start.floor);
      told.textContent = `Starting from ${start.label}.`;
    };
  }

  const seen = new IntersectionObserver(
    async (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      // Loaded now, so a new rank never shows up as an empty spot.
      for (const rung of rungs) new Image().src = rung.icon;
      const mine = turn;
      for (const next of mine ? [] : calm ? intro.slice(-1) : intro) {
        if (mine !== turn) return;
        moveTo(next);
        await wait(620);
      }
    },
    { threshold: 0.55 },
  );
  seen.observe(stage);
}

/** Shows the picture of the step in the middle of the screen. */
function followMatch() {
  const pictures = [...document.querySelectorAll('.screen img')];
  const steps = [...document.querySelectorAll('.steps li')];
  const middle = new IntersectionObserver(
    (entries) => {
      const step = entries.find((entry) => entry.isIntersecting)?.target;
      if (!step) return;
      const at = steps.indexOf(step);
      for (const list of [steps, pictures]) list.forEach((item, i) => item.classList.toggle('on', i === at));
    },
    { rootMargin: '-49% 0px -49% 0px' },
  );
  for (const step of steps) middle.observe(step);
}
