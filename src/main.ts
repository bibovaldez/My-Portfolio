import './styles/tokens.css';
import './styles/layout.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import {
  MARQUEE_TILES,
  PROFILE,
  PROJECTS,
  ROLE_SKILL_CERTS,
  SERVICES,
} from './data/resume';
import { initNavDrawer, initProjectModal } from './components/modals';
import { initHeroLiquidSlideshow } from './three/heroLiquidSlideshow';
import { initHeroCorner3D } from './three/heroCorner3D';
import { initGearScene } from './three/gearScene';
import { initFooterPlayground } from './physics/footerPlayground';

gsap.registerPlugin(ScrollTrigger);

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ==========================================================================
   HERO WEBGL BACKDROP, ENTRANCE CHOREOGRAPHY & SELECTED WORK THUMBNAIL DOCK
   ========================================================================== */
function initHeroSlideshow(openProjectByIndex: (index: number) => void): void {
  const heroSection = document.getElementById('hero');
  const heroFrame = document.getElementById('hero-frame');
  const liquidCanvas = document.getElementById('hero-liquid-canvas') as HTMLCanvasElement | null;
  const cornersCanvas = document.getElementById('hero-corners-canvas') as HTMLCanvasElement | null;
  const scrubber = document.getElementById('hero-scrubber');
  const captionEl = document.getElementById('hero-slide-caption');

  if (!heroSection || !scrubber || !liquidCanvas) return;

  const backdropUrls = PROJECTS.map((p) => p.heroBackdrop);
  const liquid = initHeroLiquidSlideshow(liquidCanvas, heroSection, backdropUrls);

  if (cornersCanvas && heroFrame) {
    initHeroCorner3D(cornersCanvas, heroFrame);
  }

  // Controlled, precision entrance reveal for main Hero typography
  if (!prefersReducedMotion()) {
    gsap.from(
      [
        '.hero-kicker',
        '.hero-wordmark',
        '.hero-role-pill',
        '.hero-value-prop',
        '.hero-mobile-actions',
        '.hero-scrubber',
      ],
      {
        y: 16,
        opacity: 0,
        duration: 0.78,
        stagger: 0.065,
        ease: 'expo.out',
        clearProps: 'transform,opacity',
      }
    );
  }

  const thumbBtns: HTMLButtonElement[] = [];

  PROJECTS.forEach((project, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `scrubber-thumb${idx === 0 ? ' is-active' : ''}`;
    btn.dataset.active = idx === 0 ? 'true' : 'false';
    btn.setAttribute(
      'aria-label',
      `Open case study ${idx + 1}: ${project.title} (${project.category})`
    );

    const mediaWrap = document.createElement('span');
    mediaWrap.className = 'scrubber-thumb-media';

    const thumbImg = document.createElement('img');
    thumbImg.src = project.image;
    thumbImg.alt = '';
    thumbImg.width = 76;
    thumbImg.height = 50;
    if (idx > 0) {
      thumbImg.setAttribute('fetchpriority', 'low');
      thumbImg.loading = 'lazy';
    }
    thumbImg.decoding = 'async';
    mediaWrap.appendChild(thumbImg);

    const metaWrap = document.createElement('span');
    metaWrap.className = 'scrubber-thumb-meta';

    const catSpan = document.createElement('span');
    catSpan.className = 'scrubber-thumb-cat';
    catSpan.textContent = `0${idx + 1} · ${project.category}`;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'scrubber-thumb-title';
    nameSpan.textContent = project.shortTitle;

    metaWrap.append(catSpan, nameSpan);

    const progress = document.createElement('span');
    progress.className = 'scrubber-progress';
    progress.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('span');
    bar.className = 'scrubber-progress-bar';
    progress.appendChild(bar);

    btn.append(mediaWrap, metaWrap, progress);
    scrubber.appendChild(btn);
    thumbBtns.push(btn);
  });

  let activeIndex = 0;
  let timerId: number | undefined;
  let dockHovered = false;
  const SLIDE_DURATION = 6200;

  function setSlide(nextIdx: number, scrollIntoDock = false): void {
    const normalized = ((nextIdx % PROJECTS.length) + PROJECTS.length) % PROJECTS.length;
    const changed = normalized !== activeIndex;
    activeIndex = normalized;

    if (changed) {
      liquid.goToSlide(activeIndex);
    }

    thumbBtns.forEach((btn, i) => {
      const isActive = i === activeIndex;
      btn.classList.remove('is-active');
      btn.dataset.active = isActive ? 'true' : 'false';
      if (isActive) {
        void btn.offsetWidth;
        btn.classList.add('is-active');
        if (scrollIntoDock) {
          btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }
    });

    if (captionEl) {
      const p = PROJECTS[activeIndex];
      captionEl.textContent = `0${activeIndex + 1} · ${p.category.toUpperCase()} : ${p.title.toUpperCase()}`;
    }
  }

  function startAutoAdvance(): void {
    if (prefersReducedMotion()) return;
    window.clearInterval(timerId);
    timerId = window.setInterval(() => {
      if (!dockHovered) {
        setSlide(activeIndex + 1, false);
      }
    }, SLIDE_DURATION);
  }

  scrubber.addEventListener('pointerenter', () => {
    dockHovered = true;
  });
  scrubber.addEventListener('pointerleave', () => {
    dockHovered = false;
    startAutoAdvance();
  });

  thumbBtns.forEach((btn, idx) => {
    // Hover smoothly previews the real project backdrop & active indicator
    btn.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        setSlide(idx, false);
      }
    });

    // Focus previews the project for keyboard navigation
    btn.addEventListener('focus', () => {
      setSlide(idx, true);
    });

    // Click / Enter / Space opens the full real Project Case Study dialog
    btn.addEventListener('click', () => {
      setSlide(idx, true);
      openProjectByIndex(idx);
    });

    // Left / Right / Home / End arrow-key navigation across the Selected Work dock
    btn.addEventListener('keydown', (e) => {
      let target: number | null = null;
      if (e.key === 'ArrowRight') target = (idx + 1) % thumbBtns.length;
      else if (e.key === 'ArrowLeft') target = (idx - 1 + thumbBtns.length) % thumbBtns.length;
      else if (e.key === 'Home') target = 0;
      else if (e.key === 'End') target = thumbBtns.length - 1;

      if (target !== null) {
        e.preventDefault();
        thumbBtns[target]?.focus();
      }
    });
  });

  setSlide(0, false);
  startAutoAdvance();

  // Populate Landing Page Core Skills Bar docked directly below Hero
  const heroSkillsTrack = document.getElementById('hero-skills-track');
  if (heroSkillsTrack) {
    const heroSkills: Array<{ label: string; tone: 'orange' | 'blue' | 'light' }> = [
      { label: 'GoHighLevel (GHL) Automation & Forms', tone: 'orange' },
      { label: 'Power Apps & Power Automate', tone: 'blue' },
      { label: 'Netlify & Web Development', tone: 'light' },
      { label: 'Microsoft Azure & Hybrid AD', tone: 'blue' },
      { label: 'Claude Code & AI Workflows', tone: 'orange' },
      { label: 'HyperFrames & FFmpeg Video Pipeline', tone: 'light' },
      { label: 'Global IT Service Desk & Licensing', tone: 'blue' },
      { label: 'Instagram Reels, Stories & TikTok', tone: 'orange' },
      { label: 'Slack Lists & Team Operations', tone: 'light' },
      { label: 'Python, Laravel & Webhooks', tone: 'blue' },
      { label: 'Cisco Network & Data Security', tone: 'orange' },
    ];
    const looped = [...heroSkills, ...heroSkills];
    heroSkillsTrack.innerHTML = looped
      .map(
        (s) =>
          `<a href="#services" class="hero-skill-chip is-${s.tone}"><span class="hero-skill-chip-tag" aria-hidden="true"></span>${s.label}</a>`
      )
      .join('');
  }
}

/* ==========================================================================
   ABOUT BIO (WORD-BY-WORD GSAP REVEAL) & SINE-WAVE MARQUEE
   ========================================================================== */
const MARQUEE_ICONS: Record<string, string> = {
  medspa: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2L14.8 9.2L22 12L14.8 14.8L12 22L9.2 14.8L2 12L9.2 9.2Z"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3L20 6.5V12.5C20 17.2 16.6 20.8 12 22C7.4 20.8 4 17.2 4 12.5V6.5L12 3Z"/><path d="M9 12L11 14L15.5 9.5"/></svg>`,
  funnel: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="3 4 21 4 14 13 14 19 10 21 10 13 3 4"/></svg>`,
  flow: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M10 6.5H15.5C16.6 6.5 17.5 7.4 17.5 8.5V14"/><path d="M6.5 10V15.5C6.5 16.6 7.4 17.5 8.5 17.5H14"/></svg>`,
  cloud: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17.5 19H7A5 5 0 0 1 6.4 9.1A6.5 6.5 0 0 1 19 11A4 4 0 0 1 17.5 19Z"/></svg>`,
  web: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/></svg>`,
  ai: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2V6M15 2V6M9 18V22M15 18V22M2 9H6M2 15H6M18 9H22M18 15H22"/></svg>`,
  video: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="2" y="5" width="14" height="14" rx="2"/><polygon points="16 10 22 7 22 17 16 14 16 10"/></svg>`,
};

function initAboutSection(): void {
  const bioEl = document.getElementById('about-bio');
  const marqueeTrack = document.getElementById('marquee-track');
  const operatorCard = document.getElementById('operator-id-card');

  if (bioEl) {
    bioEl.innerHTML = '';
    PROFILE.bioSentences.forEach((sentence) => {
      const p = document.createElement('p');
      sentence.split(' ').forEach((word) => {
        const span = document.createElement('span');
        span.className = 'bio-word';
        span.textContent = word;
        p.appendChild(span);
      });
      bioEl.appendChild(p);
    });

    const words = bioEl.querySelectorAll('.bio-word');
    if (!prefersReducedMotion() && words.length > 0) {
      gsap.fromTo(
        words,
        { opacity: 0.18, y: 10 },
        {
          opacity: 1,
          y: 0,
          stagger: 0.035,
          ease: 'none',
          scrollTrigger: {
            trigger: bioEl,
            start: 'top 82%',
            end: 'bottom 52%',
            scrub: 0.55,
          },
        }
      );
    }
  }

  // Subtle 3D tilt on Operator Identity Card (fine pointer desktop only)
  if (operatorCard && !prefersReducedMotion() && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    operatorCard.addEventListener(
      'pointermove',
      (e) => {
        const r = operatorCard.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
        const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
        operatorCard.style.transform = `rotateX(${(-ny * 4.5).toFixed(2)}deg) rotateY(${(nx * 5.5).toFixed(2)}deg)`;
      },
      { passive: true }
    );
    operatorCard.addEventListener('pointerleave', () => {
      operatorCard.style.transform = 'rotateX(0deg) rotateY(0deg)';
    });
  }

  if (marqueeTrack) {
    marqueeTrack.innerHTML = '';
    const items = [...MARQUEE_TILES, ...MARQUEE_TILES];
    items.forEach((tile, idx) => {
      const pill = document.createElement('div');
      pill.className = `marquee-pill tone-${tile.tone}`;
      pill.style.setProperty('--wave-delay', `${(-idx * 0.45).toFixed(2)}s`);
      pill.innerHTML = `
        <span class="marquee-icon-box" aria-hidden="true">${MARQUEE_ICONS[tile.icon] ?? MARQUEE_ICONS.ai}</span>
        <div class="marquee-pill-copy">
          <span class="marquee-pill-cat">${tile.category}</span>
          <span class="marquee-pill-title">${tile.label}</span>
        </div>
      `;
      marqueeTrack.appendChild(pill);
    });
  }
}

/* ==========================================================================
   SELECTED PROJECTS SIDE-BY-SIDE GALLERY + DRAG / CONTROLS + LIQUID HOVER
   ========================================================================== */
function initProjectsSection(openProjectByIndex: (index: number) => void): void {
  const track = document.getElementById('projects-track');
  const prevBtn = document.getElementById('projects-prev');
  const nextBtn = document.getElementById('projects-next');
  if (!track) return;

  // 10-tooth notched industrial gear seal (masculine counterpart to reference scalloped sticker)
  const gearSealSvg = `
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <path
        d="M52 4 H68 L72 17 A40 40 0 0 1 83 22 L95 14 L106 25 L98 37 A40 40 0 0 1 103 48 L116 52 V68 L103 72 A40 40 0 0 1 98 83 L106 95 L95 106 L83 98 A40 40 0 0 1 72 103 L68 116 H52 L48 103 A40 40 0 0 1 37 98 L25 106 L14 95 L22 83 A40 40 0 0 1 17 72 L4 68 V52 L17 48 A40 40 0 0 1 22 37 L14 25 L25 14 L37 22 A40 40 0 0 1 48 17 Z"
        fill="#171A1D"
        stroke="#FF4B1F"
        stroke-width="2.5"
        stroke-linejoin="round"
      />
    </svg>
  `;

  track.innerHTML = '';
  const renderProjectSet = (isClone: boolean) => {
    PROJECTS.forEach((project, idx) => {
      const card = document.createElement('article');
      card.className = 'project-card';
      if (isClone) {
        card.setAttribute('aria-hidden', 'true');
        card.dataset.clone = 'true';
      }

      card.innerHTML = `
        <div class="project-gear-badge" aria-hidden="true">
          ${gearSealSvg}
          <span class="project-gear-badge-text">${project.badgeLine1}<br />${project.badgeLine2}</span>
        </div>
        <div class="project-thumb-wrap">
          <img src="${project.image}" alt="${isClone ? '' : project.imageAlt}" loading="lazy" decoding="async" />
        </div>
        <div class="project-card-body">
          <h3 class="project-card-title">${project.title}</h3>
          <button type="button" class="view-project-btn" data-project-index="${idx}"${isClone ? ' tabindex="-1"' : ''}>
            view project
          </button>
        </div>
      `;

      track.appendChild(card);
    });
  };
  renderProjectSet(false);
  renderProjectSet(true);

  const getLoopWidth = (): number => {
    const cards = track.querySelectorAll<HTMLElement>('.project-card');
    const first = cards[0];
    const firstClone = cards[PROJECTS.length];
    return first && firstClone ? firstClone.offsetLeft - first.offsetLeft : 0;
  };

  // Prev / Next gallery nudges
  const getScrollStep = () => {
    const firstCard = track.querySelector<HTMLElement>('.project-card');
    return firstCard ? firstCard.offsetWidth + 28 : 560;
  };

  prevBtn?.addEventListener('click', () => {
    track.scrollBy({ left: -getScrollStep(), behavior: 'smooth' });
  });

  nextBtn?.addEventListener('click', () => {
    track.scrollBy({ left: getScrollStep(), behavior: 'smooth' });
  });

  // Seamless auto-rolling horizontal side loop (pauses on hover/focus/touch/offscreen)
  const ROLL_SPEED = 48;
  let rollPos = track.scrollLeft;
  let hoverPaused = false;
  let touchPaused = false;
  let focusPaused = false;
  let offscreen = true;
  let touchResumeTimer: number | undefined;
  let isDown = false;
  let hasDragged = false;
  let startX = 0;
  let startScrollLeft = 0;
  let lastT = performance.now();

  const rollTick = (now: number) => {
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    const loop = getLoopWidth();
    if (loop > 0 && !prefersReducedMotion()) {
      if (Math.abs(track.scrollLeft - rollPos) > 1.5) {
        rollPos = track.scrollLeft;
      }
      if (!hoverPaused && !touchPaused && !focusPaused && !offscreen && !isDown) {
        rollPos += ROLL_SPEED * dt;
      }
      if (rollPos >= loop) rollPos -= loop;
      else if (rollPos < 0) rollPos += loop;
      if (Math.abs(track.scrollLeft - rollPos) > 0.01) {
        track.scrollLeft = rollPos;
      }
    }
    requestAnimationFrame(rollTick);
  };
  requestAnimationFrame(rollTick);

  new IntersectionObserver(
    (entries) => {
      offscreen = !(entries[0]?.isIntersecting ?? false);
    },
    { threshold: 0.1 }
  ).observe(track);

  track.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') hoverPaused = true;
  });
  track.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') hoverPaused = false;
  });
  track.addEventListener('focusin', () => {
    focusPaused = true;
  });
  track.addEventListener('focusout', () => {
    focusPaused = false;
  });
  track.addEventListener(
    'touchstart',
    () => {
      touchPaused = true;
      window.clearTimeout(touchResumeTimer);
    },
    { passive: true }
  );
  const resumeTouch = () => {
    window.clearTimeout(touchResumeTimer);
    touchResumeTimer = window.setTimeout(() => {
      touchPaused = false;
    }, 1800);
  };
  track.addEventListener('touchend', resumeTouch, { passive: true });
  track.addEventListener('touchcancel', resumeTouch, { passive: true });

  track.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    isDown = true;
    hasDragged = false;
    startX = e.clientX;
    startScrollLeft = track.scrollLeft;
    track.setPointerCapture(e.pointerId);
  });

  track.addEventListener('pointermove', (e) => {
    if (!isDown) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 4) {
      hasDragged = true;
      track.classList.add('is-dragging');
    }
    if (hasDragged) {
      track.scrollLeft = startScrollLeft - dx;
    }
  });

  const endDrag = () => {
    isDown = false;
    track.classList.remove('is-dragging');
  };

  track.addEventListener('pointerup', endDrag);
  track.addEventListener('pointercancel', endDrag);

  track.querySelectorAll<HTMLButtonElement>('.view-project-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.projectIndex ?? 0);
      openProjectByIndex(idx);
    });
  });
}

/* ==========================================================================
   SERVICES SECTION (6 ALTERNATING CARDS + 3D MODULAR AUTOMATION REACTOR)
   ========================================================================== */
function initServicesSection(): void {
  const container = document.getElementById('services-cards');
  const sectionEl = document.getElementById('services');
  const gearCanvas = document.getElementById('gear-canvas') as HTMLCanvasElement | null;

  if (container) {
    container.innerHTML = '';
    SERVICES.forEach((service, idx) => {
      const card = document.createElement('article');
      card.className = `service-card side-${service.side}`;

      const pillsHtml = service.pills
        .map(
          (pill) =>
            `<span class="service-pill tone-${pill.tone}" style="--pill-angle: ${pill.angle}deg">${pill.label}</span>`
        )
        .join('');

      card.innerHTML = `
        <div>
          <span class="service-card-index">0${idx + 1} // CAPABILITY</span>
          <h3 class="service-card-title">${service.title}</h3>
          <p class="service-card-desc">${service.description}</p>
        </div>
        <div class="service-pills">${pillsHtml}</div>
      `;

      container.appendChild(card);

      if (!prefersReducedMotion()) {
        const startRotation = service.side === 'left' ? -6 : 6;
        gsap.fromTo(
          card,
          { rotate: startRotation, y: 44 },
          {
            rotate: 0,
            y: 0,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 90%',
              end: 'center 52%',
              scrub: 0.6,
            },
          }
        );

        // Crisp exponential ease-out pill cascade (zero bounce overshoot)
        const pills = card.querySelectorAll('.service-pill');
        gsap.fromTo(
          pills,
          { y: -22, opacity: 0, scale: 0.94 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.38,
            stagger: 0.045,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 78%',
              once: true,
            },
          }
        );
      } else {
        card.style.transform = 'none';
      }
    });
  }

  if (gearCanvas && sectionEl) {
    initGearScene(gearCanvas, sectionEl);
  }
}

/* ==========================================================================
   ARCHIVE — 9 ROLE SKILLS WITH LINKEDIN CERTIFICATION HOVER REVEAL
   ========================================================================== */
function initArchiveSection(): void {
  const fieldEl = document.getElementById('archive-burst-field');
  if (!fieldEl) return;

  fieldEl.innerHTML = '';
  ROLE_SKILL_CERTS.forEach((item) => {
    const card = document.createElement('article');
    card.className = `skill-cert-card accent-${item.accent}`;
    card.tabIndex = 0;

    card.innerHTML = `
      <div class="skill-cert-front">
        <div class="skill-cert-top">
          <span class="skill-cert-num">${item.index} // SKILL</span>
          <span class="skill-cert-domain">${item.domain}</span>
        </div>
        <div>
          <h3 class="skill-cert-role">${item.roleSkill}</h3>
          <p class="skill-cert-summary">${item.summary}</p>
        </div>
        <div class="skill-cert-hint">
          <span>${item.issuer}</span>
          <span class="skill-cert-hint-tag">HOVER FOR CERT →</span>
        </div>
      </div>

      <div class="skill-cert-overlay" aria-label="LinkedIn verified certificate">
        <div>
          <span class="cert-overlay-badge">● LINKEDIN VERIFIED · ${item.issued}</span>
          <h4 class="cert-overlay-title">${item.certTitle}</h4>
        </div>
        <div class="cert-overlay-meta">
          <span>Issuer: ${item.issuer}</span>
          ${item.credentialId ? `<span class="cert-overlay-id">Credential ID: ${item.credentialId}</span>` : ''}
        </div>
        <div class="cert-overlay-skills">
          ${item.skills.map((s) => `<span class="cert-overlay-skill-pill">${s}</span>`).join('')}
        </div>
        <a
          href="${item.verifyUrl}"
          target="_blank"
          rel="noopener noreferrer"
          class="cert-verify-link"
        >
          <span>Show Credential on LinkedIn</span>
          <span aria-hidden="true">↗</span>
        </a>
      </div>
    `;

    card.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('a')) return;
      card.classList.toggle('is-flipped');
    });

    fieldEl.appendChild(card);
  });
}

/* ==========================================================================
   CONTACT FORM (NETLIFY-READY WITH INSTANT CLIENT CONFIRMATION)
   ========================================================================== */
function initContactForm(): void {
  const form = document.getElementById('contact-form') as HTMLFormElement | null;
  const feedback = document.getElementById('contact-feedback');
  const submitBtn = document.getElementById('contact-submit') as HTMLButtonElement | null;

  if (!form || !feedback || !submitBtn) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const name = String(formData.get('name') ?? '').trim();

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending...';
    feedback.textContent = '';

    try {
      const encoded = new URLSearchParams();
      formData.forEach((value, key) => {
        encoded.append(key, String(value));
      });

      await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: encoded.toString(),
      }).catch(() => {
        // Local dev preview fallback
      });

      feedback.textContent = `Thanks${name ? `, ${name}` : ''}! Your inquiry has been received. John Rey will reply shortly.`;
      form.reset();
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Start a Project With Me';
    }
  });
}

/* ==========================================================================
   INTERACTIVE 2D PHYSICS FOOTER
   ========================================================================== */
function initFooter(): void {
  const canvas = document.getElementById('footer-physics-canvas') as HTMLCanvasElement | null;
  const stage = document.getElementById('footer-physics-stage');

  if (canvas && stage) {
    initFooterPlayground(canvas, stage);
  }
}

/* ==========================================================================
   BOOT
   ========================================================================== */
function boot(): void {
  initNavDrawer();
  const projectModal = initProjectModal(PROJECTS);
  initHeroSlideshow(projectModal.openProjectByIndex);
  initAboutSection();
  initProjectsSection(projectModal.openProjectByIndex);
  initServicesSection();
  initArchiveSection();
  initContactForm();
  initFooter();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
