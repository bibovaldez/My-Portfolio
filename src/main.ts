import './styles/tokens.css';
import './styles/layout.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import {
  ARCHIVE_TILES,
  HERO_SLIDES,
  MARQUEE_TILES,
  PROFILE,
  PROJECTS,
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
   SHARED SVG LIQUID DISPLACEMENT HOVER RIPPLE (PROJECT & ARCHIVE IMAGES)
   ========================================================================== */
let activeLiquidTween: gsap.core.Tween | null = null;
let activeLiquidImg: HTMLImageElement | null = null;

function attachLiquidImageHover(wrapper: HTMLElement): void {
  const img = wrapper.querySelector('img');
  const dispMap = document.getElementById('liquid-disp');
  if (!img || !dispMap) return;

  wrapper.addEventListener('pointerenter', () => {
    if (prefersReducedMotion()) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    if (activeLiquidImg && activeLiquidImg !== img) {
      activeLiquidImg.classList.remove('is-liquid-hovering');
    }
    activeLiquidTween?.kill();
    activeLiquidImg = img;
    img.classList.add('is-liquid-hovering');

    activeLiquidTween = gsap.fromTo(
      dispMap,
      { attr: { scale: 28 } },
      {
        attr: { scale: 0 },
        duration: 0.62,
        ease: 'power3.out',
        onComplete: () => {
          img.classList.remove('is-liquid-hovering');
          if (activeLiquidImg === img) activeLiquidImg = null;
        },
      }
    );
  });
}

/* ==========================================================================
   HERO WEBGL LIQUID SLIDESHOW & HOVER-TRIGGERED 6-THUMBNAIL SCRUBBER
   ========================================================================== */
function initHeroSlideshow(): void {
  const heroSection = document.getElementById('hero');
  const heroFrame = document.getElementById('hero-frame');
  const liquidCanvas = document.getElementById('hero-liquid-canvas') as HTMLCanvasElement | null;
  const cornersCanvas = document.getElementById('hero-corners-canvas') as HTMLCanvasElement | null;
  const scrubber = document.getElementById('hero-scrubber');
  const captionEl = document.getElementById('hero-slide-caption');

  if (!heroSection || !scrubber || !liquidCanvas) return;

  const liquid = initHeroLiquidSlideshow(
    liquidCanvas,
    heroSection,
    HERO_SLIDES.map((s) => s.src)
  );

  if (cornersCanvas && heroFrame) {
    initHeroCorner3D(cornersCanvas, heroFrame);
  }

  const thumbBtns: HTMLButtonElement[] = [];

  HERO_SLIDES.forEach((slide, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `scrubber-thumb${idx === 0 ? ' is-active' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
    btn.setAttribute('aria-label', `Slide ${idx + 1}: ${slide.caption}`);

    const thumbImg = document.createElement('img');
    thumbImg.src = slide.src;
    thumbImg.alt = '';
    thumbImg.loading = 'eager';

    const progress = document.createElement('span');
    progress.className = 'scrubber-progress';
    const bar = document.createElement('span');
    bar.className = 'scrubber-progress-bar';
    progress.appendChild(bar);

    btn.append(thumbImg, progress);
    scrubber.appendChild(btn);
    thumbBtns.push(btn);
  });

  let activeIndex = 0;
  let timerId: number | undefined;
  const SLIDE_DURATION = 5200;

  function setSlide(nextIdx: number): void {
    const normalized = ((nextIdx % HERO_SLIDES.length) + HERO_SLIDES.length) % HERO_SLIDES.length;
    const changed = normalized !== activeIndex;
    activeIndex = normalized;

    if (changed) {
      liquid.goToSlide(activeIndex);
    }

    thumbBtns.forEach((btn, i) => {
      const isActive = i === activeIndex;
      btn.classList.remove('is-active');
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      if (isActive) {
        void btn.offsetWidth;
        btn.classList.add('is-active');
      }
    });

    if (captionEl) {
      captionEl.textContent = `${HERO_SLIDES[activeIndex].label} : ${HERO_SLIDES[activeIndex].caption.toUpperCase()}`;
    }
  }

  function startAutoAdvance(): void {
    if (prefersReducedMotion()) return;
    window.clearInterval(timerId);
    timerId = window.setInterval(() => {
      setSlide(activeIndex + 1);
    }, SLIDE_DURATION);
  }

  thumbBtns.forEach((btn, idx) => {
    // HOVER triggers the WebGL liquid transition immediately (no click required!)
    btn.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        setSlide(idx);
        startAutoAdvance();
      }
    });

    // Click / tap support for keyboard & touch users
    btn.addEventListener('click', () => {
      setSlide(idx);
      startAutoAdvance();
    });
  });

  setSlide(0);
  startAutoAdvance();
}

/* ==========================================================================
   ABOUT BIO (WORD-BY-WORD GSAP REVEAL) & SINE-WAVE MARQUEE
   ========================================================================== */
function initAboutSection(): void {
  const bioEl = document.getElementById('about-bio');
  const marqueeTrack = document.getElementById('marquee-track');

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

  if (marqueeTrack) {
    marqueeTrack.innerHTML = '';
    const items = [...MARQUEE_TILES, ...MARQUEE_TILES];
    items.forEach((tile, idx) => {
      const pill = document.createElement('span');
      pill.className = `marquee-pill tone-${tile.tone}`;
      pill.style.setProperty('--wave-delay', `${(-idx * 0.45).toFixed(2)}s`);
      pill.textContent = tile.label;
      marqueeTrack.appendChild(pill);
    });
  }
}

/* ==========================================================================
   SELECTED PROJECTS STACKED EDITORIAL SHOWCASE + LIQUID IMAGE HOVER
   ========================================================================== */
function initProjectsSection(openProjectByIndex: (index: number) => void): void {
  const track = document.getElementById('projects-track');
  if (!track) return;

  const hexSealSvg = `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <polygon
        points="50,4 89,22 96,64 68,94 32,94 4,64 11,22"
        fill="#0B0F14"
        stroke="#FF5A1F"
        stroke-width="2.5"
        stroke-linejoin="round"
      />
      <polygon
        points="50,12 81,27 87,61 64,86 36,86 13,61 19,27"
        fill="none"
        stroke="rgba(236,238,233,0.18)"
        stroke-width="1.2"
      />
    </svg>
  `;

  track.innerHTML = '';
  PROJECTS.forEach((project, idx) => {
    const card = document.createElement('article');
    card.className = 'project-card';

    card.innerHTML = `
      <div class="project-gear-badge" aria-hidden="true">
        ${hexSealSvg}
        <span class="project-gear-badge-text">${project.badgeLine1}<br />${project.badgeLine2}</span>
      </div>
      <div class="project-thumb-wrap">
        <img src="${project.image}" alt="${project.imageAlt}" loading="lazy" decoding="async" />
      </div>
      <div class="project-card-body">
        <h3 class="project-card-title">${project.title}</h3>
        <button type="button" class="view-project-btn" data-project-index="${idx}">
          view project <span aria-hidden="true">→</span>
        </button>
      </div>
    `;

    track.appendChild(card);

    const thumbWrap = card.querySelector<HTMLElement>('.project-thumb-wrap');
    if (thumbWrap) {
      attachLiquidImageHover(thumbWrap);
    }

    if (!prefersReducedMotion()) {
      gsap.fromTo(
        card,
        { y: 44, scale: 0.97, opacity: 0.88 },
        {
          y: 0,
          scale: 1,
          opacity: 1,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: card,
            start: 'top 90%',
            end: 'top 48%',
            scrub: 0.5,
          },
        }
      );
    }
  });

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
   ARCHIVE & CERTIFICATIONS (9-TILE SCROLL BURST + LIQUID IMAGE HOVER)
   ========================================================================== */
function initArchiveSection(): void {
  const sectionEl = document.getElementById('archive');
  const fieldEl = document.getElementById('archive-burst-field');
  if (!sectionEl || !fieldEl) return;

  fieldEl.innerHTML = '';
  const tileEls: Array<{ el: HTMLElement; tx: number; ty: number; rot: number; isCenter: boolean }> = [];

  ARCHIVE_TILES.forEach((tile) => {
    const isCenter = tile.id === 'cred-bsit';
    const el = document.createElement('div');
    if (tile.kind === 'image') {
      el.className = 'archive-tile archive-tile-image';
      el.innerHTML = `
        <img src="${tile.src}" alt="${tile.alt}" loading="lazy" decoding="async" />
        <span class="archive-tile-caption">${tile.caption}</span>
      `;
      attachLiquidImageHover(el);
    } else {
      el.className = `archive-tile archive-tile-credential accent-${tile.accent}${isCenter ? ' is-center' : ''}`;
      el.innerHTML = `
        <div>
          <span class="cred-issuer">${tile.issuer}</span>
          <h3 class="cred-title">${tile.title}</h3>
          <p class="cred-detail">${tile.detail}</p>
        </div>
        <span class="cred-year">${tile.year}</span>
      `;
    }

    fieldEl.appendChild(el);
    tileEls.push({ el, tx: tile.tx, ty: tile.ty, rot: tile.rot, isCenter });
  });

  const mm = gsap.matchMedia();
  mm.add('(min-width: 769px)', () => {
    if (prefersReducedMotion()) {
      tileEls.forEach(({ el, tx, ty, rot }) => {
        gsap.set(el, {
          x: `${tx}vw`,
          y: `${ty}vh`,
          rotate: rot,
          scale: 1,
          opacity: 1,
        });
      });
      return;
    }

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: sectionEl,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.75,
      },
    });

    tileEls.forEach(({ el, tx, ty, rot, isCenter }) => {
      if (isCenter) {
        gsap.set(el, { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 });
        return;
      }
      tl.fromTo(
        el,
        {
          x: 0,
          y: 0,
          scale: 0.84,
          rotate: 0,
          opacity: 0,
        },
        {
          x: `${tx}vw`,
          y: `${ty}vh`,
          scale: 1,
          rotate: rot,
          opacity: 1,
          ease: 'power2.out',
        },
        0
      );
    });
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
  initHeroSlideshow();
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
