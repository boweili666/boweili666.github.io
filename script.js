const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Avoid animated scrolling on a direct link before fonts and media have loaded.
document.addEventListener('click', event => {
  if (event.target.closest('a[href^="#"]')) document.documentElement.classList.add('smooth-links');
}, { capture: true });

// Navigation and reading progress
const topbar = document.querySelector('.topbar');
const progressBar = document.querySelector('.scroll-progress');
const navLinks = [...document.querySelectorAll('.topbar-nav a[href^="#"]')];
const observedSections = navLinks
  .map(link => ({ link, el: document.querySelector(link.getAttribute('href')) }))
  .filter(item => item.el);

function updateScrollUI() {
  const y = window.scrollY;
  topbar?.classList.toggle('scrolled', y > 24);

  if (progressBar) {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const pct = scrollable > 0 ? Math.min(100, Math.max(0, (y / scrollable) * 100)) : 0;
    progressBar.style.width = `${pct.toFixed(2)}%`;
  }

  let activeItem = null;
  for (const item of observedSections) {
    const rect = item.el.getBoundingClientRect();
    if (rect.top <= 160) activeItem = item;
  }
  navLinks.forEach(link => link.classList.toggle('active', activeItem?.link === link));
}

window.addEventListener('scroll', updateScrollUI, { passive: true });
window.addEventListener('resize', updateScrollUI, { passive: true });
updateScrollUI();

// One animation plays per project. The clip clock controls the progress bar
// and the cut, including when playback is interrupted by backgrounding.
const reelStage = document.querySelector('.reel-stage');
if (reelStage) {
  const byId = id => document.getElementById(id);
  const slides = [...reelStage.querySelectorAll('.reel-slide')];
  const tabs = [...reelStage.querySelectorAll('[data-reel-select]')];
  const films = slides.map(slide => slide.querySelector('video'));
  const intro = byId('intro');
  const toggle = byId('reel-toggle'), jump = byId('reel-jump'), demo = byId('reel-demo');
  const player = byId('research-player'), host = byId('research-media');
  const pad = n => String(n).padStart(2, '0');
  const wrap = n => (n + slides.length) % slides.length;
  let current = 0, inView = true, paused = reduceMotion.matches, task = 0;
  let frame = 0, pending = 0, latch = false;
  const canPlay = () => !paused && inView && !document.hidden && !player.open &&
    !intro.open && !document.documentElement.classList.contains('intro-pending');

  function controls() {
    reelStage.classList.toggle('is-paused', paused);
    toggle.title = paused ? 'Play gallery' : 'Pause gallery';
    toggle.setAttribute('aria-label', toggle.title);
  }
  function tick() {
    cancelAnimationFrame(frame);
    const video = films[current];
    if (!canPlay()) return;
    const duration = video.duration;
    if (Number.isFinite(duration) && duration > 0) {
      tabs[current].style.setProperty('--played', Math.min(1,video.currentTime/duration));
    }
    frame = requestAnimationFrame(tick);
  }
  function loadNext() {
    const next = films[wrap(current+1)];
    if (!navigator.connection?.saveData && next.readyState < 2) next.preload = 'auto';
  }
  function rewind(video) {
    const slide = video.parentElement;
    if (slide.id === 'demo-arstag' && !slide.classList.contains('is-resetting')) {
      slide.classList.add('is-resetting');
      video.addEventListener('seeked', () => slide.classList.remove('is-resetting'), {once:true});
    }
    video.currentTime = 0;
  }
  function sync() {
    const id = ++task;
    controls();
    clearTimeout(pending);
    cancelAnimationFrame(frame);
    films.forEach((v, i) => { if (i !== current || !canPlay()) v.pause(); });
    if (!canPlay()) return;
    const video = films[current];
    loadNext();
    if (video.ended) rewind(video);
    video.muted = true;
    video.play().then(() => {
      if (id === task && canPlay()) tick();
    }).catch(err => {
      if (id !== task || err.name === 'AbortError') return;
      if (err.name === 'NotAllowedError') {
        paused = true;
        controls();
      } else {
        pending = setTimeout(() => { if (id === task && canPlay()) select(current+1); }, 1800);
      }
    });
  }
  function select(n, focus = false) {
    const next = wrap(n);
    current = next;
    for (const [i,slide] of slides.entries()) {
      const active = i === current;
      slide.classList.toggle('is-active', active);
      slide.setAttribute('aria-hidden', String(!active));
      tabs[i].setAttribute('aria-selected', String(active));
      tabs[i].tabIndex = active ? 0 : -1;
      tabs[i].style.setProperty('--played', 0);
    }
    const {title, sub, href, film} = slides[current].dataset;
    byId('reel-counter').textContent = pad(current+1)+' / '+pad(slides.length);
    byId('reel-caption-title').textContent = title;
    byId('reel-caption-sub').textContent = sub;
    jump.href = href;
    jump.setAttribute('aria-label','Project details for '+title);
    demo.querySelector('span').textContent = film ? 'Demo' : 'Explore';
    demo.title = film ? 'Watch the original '+title+' demo' : 'Explore the 3D hand motion';
    demo.setAttribute('aria-label', demo.title);
    const video = films[current];
    if (video.readyState >= 1 && video.currentTime > 0) rewind(video);
    if (focus) tabs[current].focus({preventScroll:true});
    sync();
  }
  for (const [i,tab] of tabs.entries()) {
    films[i].addEventListener('ended', () => {
      if (i !== current || !canPlay()) return;
      const keep = latch || reelStage.querySelector('.reel-tab:focus-visible');
      if (keep) { rewind(films[i]); sync(); }
      else select(current+1);
    });
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', event => {
      const indexes = {ArrowRight: i+1, ArrowLeft: i-1, Home: 0, End: slides.length-1};
      if (!Object.hasOwn(indexes,event.key)) return;
      event.preventDefault();
      select(indexes[event.key],true);
    });
  }
  // Keep the caption target stable as the visitor moves to either link.
  const caption = reelStage.querySelector('.reel-caption-bar');
  caption.addEventListener('pointerenter', e => { if (e.pointerType==='mouse') latch = true; });
  caption.addEventListener('pointerleave', () => { latch = false; });
  caption.addEventListener('focusin', () => { latch = true; });
  caption.addEventListener('focusout', () => { latch = false; });
  byId('reel-prev').onclick = () => select(current-1);
  byId('reel-next').onclick = () => select(current+1);
  toggle.onclick = () => { paused = !paused; sync(); };
  let pan;
  const viewport = byId('reel-viewport');
  viewport.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    pan = [e.clientX, e.clientY, current];
    if (e.isTrusted) viewport.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener('pointercancel', () => { pan = null; });
  viewport.addEventListener('pointerup', e => {
    if (!pan) return;
    const dx = e.clientX-pan[0], dy = e.clientY-pan[1];
    if (Math.abs(dx)>28 && Math.abs(dx)>1.3*Math.abs(dy)) select(pan[2]+(dx<0?1:-1));
    pan = null;
  });
  const openDemo = slide => {
    if (player.open || intro.open) return;
    const {title,film,cover} = slide.dataset;
    byId('research-title').textContent = title;
    player.classList.toggle('is-interactive', !film);
    player.showModal();
    document.documentElement.classList.add('demo-open');
    sync();
    if (film) {
      const demoVideo=document.createElement('video');
      demoVideo.controls = true;demoVideo.playsInline = true;demoVideo.muted = true;
      demoVideo.setAttribute('aria-label',title+' original project demonstration');
      demoVideo.poster=cover;demoVideo.src=film;
      host.replaceChildren(demoVideo);
      demoVideo.play().catch(()=>{});
    } else {
      const view=document.createElement('iframe');
      view.title='Human2Sim interactive hand study';
      view.src='motion/gallery/Human2Sim.html';
      host.replaceChildren(view);
      byId('full-study').href=view.src;
    }
  };
  demo.onclick=()=>openDemo(slides[current]);
  byId('persim-study').onclick=()=>openDemo(byId('demo-persim'));
  window.addEventListener('message', event => {
    if (event.data === 'close-hand-study' && player.open && event.source &&
        event.source === host.querySelector('iframe')?.contentWindow) player.close();
  });
  byId('research-close').onclick=()=>player.close();
  player.addEventListener('click', event => {
    if (event.target!==player) return;
    const r=player.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)player.close();
  });
  player.addEventListener('close',()=>{
    host.querySelector('video')?.pause();
    host.replaceChildren();
    document.documentElement.classList.remove('demo-open');
    latch=false;
    sync();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .18;
      sync();
    }, {threshold:[0,.18]}).observe(reelStage);
  }
  reduceMotion.addEventListener('change', e => { paused=e.matches;sync(); });
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('intro-state',sync);
  window.addEventListener('pageshow',sync);
  window.addEventListener('pagehide',()=>{if (player.open) player.close();films[current].pause();});
  select(0);
}

document.querySelectorAll('[data-toggle]').forEach(link => {
  link.addEventListener('click', event => {
    event.preventDefault();
    const target = document.getElementById(link.dataset.toggle);
    if (!target) return;
    const isOpen = target.classList.toggle('open');
    link.setAttribute('aria-expanded', String(isOpen));
  });
});

// Add one-click Copy buttons to every BibTeX block
document.querySelectorAll('pre.bibtex').forEach(pre => {
  const rawBib = pre.textContent.trim();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'copy-btn bib-copy-btn';
  btn.textContent = 'Copy BibTeX';
  btn.addEventListener('click', () => copyText(rawBib, btn, 'Copy BibTeX'));
  pre.appendChild(btn);
});

// Generic copy helper (email chip + bibtex)
function copyText(text, button, defaultLabel) {
  const onSuccess = () => {
    button.textContent = 'Copied ✓';
    button.classList.add('is-copied');
    setTimeout(() => {
      button.textContent = defaultLabel;
      button.classList.remove('is-copied');
    }, 1800);
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(onSuccess).catch(() => fallbackCopy(text, onSuccess));
  } else {
    fallbackCopy(text, onSuccess);
  }
}

function fallbackCopy(text, onSuccess) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    if (document.execCommand('copy')) onSuccess();
  } catch (_) {}
  document.body.removeChild(ta);
}

document.querySelectorAll('[data-copy-text]').forEach(btn => {
  const defaultLabel = btn.textContent.trim();
  btn.addEventListener('click', () => copyText(btn.dataset.copyText, btn, defaultLabel));
});

// Publication year tabs
const publicationTabs = document.querySelector('.pub-tabs');
const publicationList = document.getElementById('publication-list');
if (publicationTabs && publicationList) {
  const tabs = [...publicationTabs.querySelectorAll('[data-pub-filter]')];
  const papers = [...publicationList.querySelectorAll('[data-pub-year]')];
  const matches = (paper, year) => year === 'all' || paper.dataset.pubYear === year;

  function selectPublicationTab(tab, focus = false) {
    if (!tab) return;
    tabs.forEach(button => {
      const selected = button === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    publicationList.setAttribute('aria-labelledby', tab.id);
    papers.forEach(paper => {
      paper.hidden = !matches(paper, tab.dataset.pubFilter);
    });
    updateScrollUI();
    if (focus) tab.focus();
  }

  tabs.forEach((tab, index) => {
    const count = papers.filter(paper => matches(paper, tab.dataset.pubFilter)).length;
    const label = tab.textContent.trim();
    tab.querySelector('.pub-tab-count').textContent = count;
    tab.setAttribute('aria-label', `${label}, ${count} publications`);
    tab.addEventListener('click', () => selectPublicationTab(tab));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault();
      selectPublicationTab(tabs[next], true);
    });
  });

  function revealLinkedPublication(hash) {
    if (!hash || hash.length < 2) return;
    let id;
    try { id = decodeURIComponent(hash.slice(1)); } catch (_) { return; }
    const target = document.getElementById(id);
    const paper = target?.closest('[data-pub-year]');
    if (!paper || !publicationList.contains(paper)) return;
    if (paper.hidden) {
      const matchingTab = tabs.find(tab => tab.dataset.pubFilter === paper.dataset.pubYear);
      selectPublicationTab(matchingTab);
    }
    if (target.classList.contains('pub-extra')) {
      target.classList.add('open');
      paper.querySelector('[data-toggle="' + target.id + '"]')?.setAttribute('aria-expanded', 'true');
    }
    requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
  }

  publicationList.setAttribute('role', 'tabpanel');
  publicationList.tabIndex = 0;
  selectPublicationTab(tabs[0]);
  publicationTabs.hidden = false;
  revealLinkedPublication(window.location.hash);
  window.addEventListener('hashchange', () => revealLinkedPublication(window.location.hash));
  // WebKit can restore the previous top position after resolving a fresh hash.
  window.addEventListener('pageshow', event => {
    if (!event.persisted && location.hash) requestAnimationFrame(() => {
      if (window.scrollY === 0) revealLinkedPublication(location.hash);
    });
  });
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link && !event.defaultPrevented) revealLinkedPublication(link.getAttribute('href'));
  });
}

// Thumbnails play only when they are visible. Project videos keep native controls.
const previews = document.querySelectorAll('.pub-thumb video');
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (isIntersecting && !reduceMotion.matches) target.play().catch(() => {});
      else target.pause();
    }
  });
  previews.forEach(video => observer.observe(video));
  reduceMotion.addEventListener('change', () => {
    previews.forEach(video => {
      observer.unobserve(video);
      observer.observe(video);
    });
  });
}
