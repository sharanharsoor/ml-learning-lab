(() => {
  'use strict';

  const get = id => document.getElementById(id);
  const json = id => JSON.parse(get(id).textContent);
  const bike = json('foundation-bike-data');
  const unitOne = json('foundations-unit-1-data');
  const spam = json('foundations-unit-6-data');
  const downloads = json('foundation-downloads');
  const spamScore = x => spam.fit.intercept + spam.fit.weight * x;
  const spamProbability = x => {
    const score = spamScore(x);
    if (score >= 0) return 1 / (1 + Math.exp(-score));
    const odds = Math.exp(score);
    return odds / (1 + odds);
  };
  const spamOutcome = (actual, probability, cutoff) => probability >= cutoff
    ? (actual ? 'tp' : 'fp')
    : (actual ? 'fn' : 'tn');
  window.Foundations = Object.freeze({ bike, unitOne, spam, spamScore, spamProbability, spamOutcome });

  const pages = [...document.querySelectorAll('.course-page')];
  const railLinks = [...document.querySelectorAll('.course-rail a')];
  const pageNames = new Map(railLinks.map(link => [link.hash.slice(1), link.textContent.trim()]));
  pageNames.set('course', 'Course outline');
  const selector = get('course-unit');
  const jump = get('lesson-jump');
  const previous = [get('previous-unit'), get('bottom-previous')];
  const next = [get('next-unit'), get('bottom-next')];
  const teaching = get('teaching-view');
  let active = -1;

  function showDestination(buttons, page, shortLabel, direction) {
    const name = pageNames.get(page?.id);
    for (const button of buttons) {
      button.disabled = !page;
      button.textContent = page?.id === 'course' ? name :
        name && button.id.startsWith('bottom-') ? direction + ' · ' + name : shortLabel;
      if (name) button.setAttribute('aria-label', direction + ' · ' + name);
      else button.removeAttribute('aria-label');
    }
  }

  function show(index) {
    if (index === active) return;
    active = index;
    const current = pages[index];
    pages.forEach(page => { page.hidden = page !== current; });
    for (const link of railLinks) {
      if (link.hash === '#' + current.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    selector.value = current.id;
    const headings = [...current.querySelectorAll('[data-lesson-jump]')];
    jump.closest('.lesson-jump').hidden = headings.length === 0;
    jump.replaceChildren(
      new Option('Jump within unit', ''),
      new Option('Top of unit', current.id),
      ...headings.map(heading => new Option(heading.dataset.lessonJump, heading.id))
    );
    showDestination(previous, pages[index - 1], 'Previous', 'Previous');
    showDestination(next, pages[index + 1], 'Next unit', 'Next');
    get('course-position').textContent = current.id === 'course' ? 'Course outline' : `Unit ${index + 1} of ${pages.length - 1}`;
  }

  function navigate(id) {
    if (location.hash === '#' + id) readHash(true);
    else location.hash = id;
  }

  function readHash(focus) {
    const target = get(location.hash.slice(1));
    const page = target?.closest('.course-page');
    const index = pages.indexOf(page);
    if (index === -1) {
      if (active === -1 || !location.hash) show(0);
      return;
    }
    show(index);
    if (focus) {
      const destination = target === page ? get(page.getAttribute('aria-labelledby')) : target;
      if (!destination.hasAttribute('tabindex') && destination.tabIndex < 0) destination.tabIndex = -1;
      destination.focus({ preventScroll: true });
      if (target !== page) destination.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, 0);
    }
  }

  for (const button of previous) button.addEventListener('click', () => navigate(pages[active - 1].id));
  for (const button of next) button.addEventListener('click', () => navigate(pages[active + 1].id));
  selector.addEventListener('change', () => navigate(selector.value));
  jump.addEventListener('change', () => {
    const destination = jump.value;
    jump.value = '';
    if (destination) navigate(destination);
  });
  window.addEventListener('hashchange', () => readHash(true));
  readHash(Boolean(location.hash));

  teaching.addEventListener('click', () => {
    const enabled = document.body.classList.toggle('teaching');
    teaching.setAttribute('aria-pressed', String(enabled));
  });

  function save(href, name) {
    const link = document.createElement('a');
    link.href = href;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
  }

  for (const button of document.querySelectorAll('[data-download]')) {
    button.addEventListener('click', () => {
      const name = button.dataset.download;
      const { data, type } = downloads[name];
      const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type }));
      save(url, name);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
  get('download-foundations').addEventListener('click', () => {
    const url = new URL(location.href);
    url.hash = '';
    save(url.href, 'ML Foundations Teaching Lab.html');
  });
})();
