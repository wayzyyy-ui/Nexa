// Отдельная заставка опроса: геометрия и ритм из src/native.js, без запуска приложения.
export function playOpening() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const target = document.querySelector('.brand img');
  const main = document.querySelector('#survey-main');
  const boot = document.createElement('div');
  boot.className = 'survey-boot';
  boot.setAttribute('aria-hidden', 'true');
  boot.innerHTML = `<svg class="boot-facets" viewBox="0 0 1024 1024" aria-hidden="true">
    <path class="facet-1" d="M735.977 854.646L617.779 491.514L322.477 780.644Z" fill="currentColor" fill-opacity=".17"/>
    <path class="facet-2" d="M722.457 237.212L798.145 743.09L322.197 555.698Z" fill="currentColor" fill-opacity=".39"/>
    <path class="facet-3" d="M201.633 409.381L503.169 110.956L624.687 484.289L322.501 780.716Z" fill="currentColor" fill-opacity=".5"/>
  </svg>
  <div class="boot-mark"><svg viewBox="0 0 46 45" fill="none" aria-hidden="true"><path d="M20.5114 23.6624V28.7977L1.5 41.0349V13.3554L20.5114 2.57495V8.25654M20.5114 28.7977L1.5 13.3554M20.5114 8.25654L28.0739 13.9814M20.5114 8.25654V18.5271M43.8934 25.9569V5.05154L28.0739 13.9814M43.8934 25.9569L28.0739 13.9814M43.8934 25.9569V41.0349L20.5114 23.6624M28.0739 13.9814L20.5114 18.5271M20.5114 18.5271V23.6624" pathLength="1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
  <div class="boot-word"><img src="/research-word.svg" alt="" /></div>`;
  document.body.append(boot);
  main.inert = true;
  target.style.opacity = '0';
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    boot.remove();
    main.inert = false;
    target.style.removeProperty('opacity');
  };
  // Даже сбой анимации не должен блокировать форму.
  const fallback = setTimeout(cleanup, 2600);
  requestAnimationFrame(() => requestAnimationFrame(() => boot.classList.add('go')));
  setTimeout(() => {
    if (cleaned) return;
    try {
      const mark = boot.querySelector('.boot-mark');
      const rect = target.getBoundingClientRect();
      const dx = rect.left + rect.width / 2 - innerWidth / 2;
      const dy = rect.top + rect.height / 2 - innerHeight / 2;
      mark.animate([
        { transform: getComputedStyle(mark).transform },
        { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(${rect.width / mark.offsetWidth})` },
      ], { duration: 720, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
      boot.classList.add('leaving');
      document.querySelector('#welcome').classList.add('is-entering');
      setTimeout(() => { cleanup(); clearTimeout(fallback); }, 740);
    } catch { cleanup(); clearTimeout(fallback); }
  }, 1150);
}
