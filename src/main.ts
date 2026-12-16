/// <reference types="vite/client" />

import './styles/tokens.css';
import './styles/layout.css';

import {
  PLATFORMS,
  PROFILE,
  PROJECTS,
  ROLE_SKILL_CERTS,
  SERVICES,
} from './data/resume';
import { initNavDrawer, initProjectModal } from './components/modals';
import { initHeroCorner3D } from './three/heroCorner3D';
import { initGearScene } from './three/gearScene';
import { initFooterPlayground } from './physics/footerPlayground';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

function initHero(openProjectByIndex: (index: number) => void): void {
  const frame = document.getElementById('hero-frame');
  const canvas = document.querySelector<HTMLCanvasElement>('#hero-corners-canvas');
  const dock = document.getElementById('hero-scrubber');
  const backdrop = document.querySelector<HTMLImageElement>('#hero-backdrop');
  if (!frame || !dock || !backdrop) return;
  if (canvas) initHeroCorner3D(canvas, frame);

  const previews = new Map<string, Promise<void>>();
  let activeIndex = -1;

  const selectProject = (index: number) => {
    if (index === activeIndex) return;
    activeIndex = index;
    buttons.forEach((button, buttonIndex) => {
      button.classList.toggle('is-active', buttonIndex === index);
    });

    const url = PROJECTS[index].heroBackdrop;
    const currentBackdrop = backdrop;
    if (currentBackdrop.getAttribute('src') === url) return;

    let ready = previews.get(url);
    if (!ready) {
      const image = new Image();
      image.src = url;
      ready = image.decode();
      previews.set(url, ready);
    }
    void ready.then(() => {
      if (index === activeIndex) currentBackdrop.src = url;
    }).catch(() => previews.delete(url));
  };

  const buttons = PROJECTS.map((project, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'scrubber-thumb';
    button.setAttribute('aria-label', `Open case study: ${project.title}`);
    button.innerHTML = `
      <img src="${project.image}" alt="" width="64" height="44" decoding="async" />
      <span class="scrubber-thumb-title">${project.shortTitle}</span>
    `;
    button.addEventListener('pointerenter', (event) => {
      if (finePointer.matches && event.pointerType !== 'touch') selectProject(index);
    });
    button.addEventListener('focus', () => selectProject(index));
    button.addEventListener('click', () => {
      selectProject(index);
      openProjectByIndex(index);
    });
    button.addEventListener('keydown', (event) => {
      const last = PROJECTS.length - 1;
      const target = {
        ArrowRight: index === last ? 0 : index + 1,
        ArrowLeft: index === 0 ? last : index - 1,
        Home: 0,
        End: last,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      buttons[target].focus();
    });
    dock.append(button);
    return button;
  });
  selectProject(0);
}

function initAboutSection(): void {
  const bio = document.getElementById('about-bio');
  const tools = document.getElementById('about-tools');
  const portrait = document.querySelector<HTMLImageElement>('#about-portrait');

  for (const sentence of PROFILE.bioSentences) {
    const paragraph = document.createElement('p');
    paragraph.textContent = sentence;
    bio?.append(paragraph);
  }

  for (const platform of PLATFORMS) {
    const item = document.createElement('li');
    item.textContent = platform;
    tools?.append(item);
  }

  if (portrait) portrait.src = PROFILE.portrait;
}

function initProjectsSection(openProjectByIndex: (index: number) => void): void {
  const track = document.getElementById('projects-track');
  const previous = document.querySelector<HTMLButtonElement>('#projects-prev');
  const next = document.querySelector<HTMLButtonElement>('#projects-next');
  if (!track || !previous || !next) return;

  const cards = PROJECTS.map((project, index) => {
    const card = document.createElement('article');
    card.className = 'project-card';
    card.innerHTML = `
      <div class="project-thumb-wrap">
        <img src="${project.image}" alt="${project.imageAlt}" loading="lazy" decoding="async" />
      </div>
      <div class="project-card-body">
        <p class="mono-tag">${project.organization} &middot; ${project.year}</p>
        <h3>${project.title}</h3>
        <button type="button" class="text-link" aria-label="Read case study: ${project.title}">
          Read case study <span aria-hidden="true">&#8599;</span>
        </button>
      </div>
    `;
    card.querySelector('button')?.addEventListener('click', () => openProjectByIndex(index));
    track.append(card);
    return card;
  });

  const nudge = (direction: -1 | 1) => {
    const first = cards[0].offsetLeft;
    const current = track.scrollLeft;
    const stops = cards.map((card) => card.offsetLeft - first);
    const stop = direction === 1
      ? stops.find((position) => position > current + 4)
      : stops.reverse().find((position) => position < current - 4);
    track.scrollTo({
      left: stop ?? (direction === 1 ? track.scrollWidth : 0),
      behavior: reducedMotion.matches ? 'instant' : 'smooth',
    });
  };

  const updateControls = () => {
    previous.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
  };

  previous.addEventListener('click', () => nudge(-1));
  next.addEventListener('click', () => nudge(1));
  track.addEventListener('scroll', updateControls, { passive: true });
  new ResizeObserver(updateControls).observe(track);
  updateControls();

  // Touch and trackpad use native scrolling. A mouse can also drag the gallery.
  let dragStart: { pointerId: number; x: number; left: number } | undefined;
  track.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || (event.target as Element).closest('button')) return;
    dragStart = { pointerId: event.pointerId, x: event.clientX, left: track.scrollLeft };
    track.setPointerCapture(event.pointerId);
  });
  track.addEventListener('pointermove', (event) => {
    if (event.pointerId !== dragStart?.pointerId) return;
    const distance = event.clientX - dragStart.x;
    if (Math.abs(distance) < 4 && !track.classList.contains('is-dragging')) return;
    track.classList.add('is-dragging');
    track.scrollLeft = dragStart.left - distance;
  });
  track.addEventListener('lostpointercapture', () => {
    dragStart = undefined;
    track.classList.remove('is-dragging');
  });
}

function initServicesSection(): void {
  const runway = document.getElementById('services-cards');
  const section = document.getElementById('services');
  const canvas = document.querySelector<HTMLCanvasElement>('#gear-canvas');

  SERVICES.forEach((service) => {
    const card = document.createElement('article');
    card.className = `service-card side-${service.side}`;
    card.innerHTML = `
      <h3>${service.title}</h3>
      <p>${service.description}</p>
      <ul class="service-tools" aria-label="Tools and techniques">
        ${service.tools.map((tool) => `<li>${tool}</li>`).join('')}
      </ul>
    `;
    runway?.append(card);
  });

  if (canvas && section) initGearScene(canvas, section);
}

function initArchiveSection(): void {
  const grid = document.getElementById('archive-grid');
  if (!grid) return;

  let dismissHover: (() => void) | undefined;
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dismissHover?.();
  });

  ROLE_SKILL_CERTS.forEach((item) => {
    const card = document.createElement('article');
    const detailsId = `credential-${item.index}`;
    card.className = 'skill-cert-card';
    card.innerHTML = `
      <div class="skill-cert-content">
        <div class="skill-cert-front">
          <p class="mono-tag">${item.domain}</p>
          <h3>${item.roleSkill}</h3>
          <p>${item.summary}</p>
        </div>
        <div class="skill-cert-details" id="${detailsId}" inert>
          <p class="mono-tag">${item.issuer} &middot; ${item.issued}</p>
          <h4>${item.certTitle}</h4>
          ${item.credentialId ? `<p class="cert-id">Credential ID ${item.credentialId}</p>` : ''}
          <p>${item.skills.join(' &middot; ')}</p>
        </div>
      </div>
      <button type="button" class="cert-toggle" aria-expanded="false" aria-controls="${detailsId} ${detailsId}-verify" aria-label="Show credential details for ${item.roleSkill}">
        <span>Credential details</span><span class="cert-toggle-icon" aria-hidden="true">+</span>
      </button>
      <a class="text-link cert-link" id="${detailsId}-verify" href="${item.verifyUrl}" target="_blank" rel="noopener noreferrer" hidden>
        Verify on LinkedIn <span aria-hidden="true">&#8599;</span>
      </a>
    `;

    const toggle = card.querySelector('button')!;
    const front = card.querySelector<HTMLElement>('.skill-cert-front')!;
    const details = card.querySelector<HTMLElement>('.skill-cert-details')!;
    const verify = card.querySelector<HTMLAnchorElement>('.cert-link')!;
    let pinned = false;
    const reveal = (open: boolean) => {
      card.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', `${open ? 'Hide' : 'Show'} credential details for ${item.roleSkill}`);
      toggle.querySelector('.cert-toggle-icon')!.textContent = open ? '\u2212' : '+';
      front.inert = open;
      details.inert = !open;
      verify.hidden = !open;
    };

    const dismissPreview = () => {
      if (!pinned && document.activeElement !== verify) reveal(false);
    };
    card.addEventListener('pointerenter', (event) => {
      if (!finePointer.matches || event.pointerType === 'touch') return;
      reveal(true);
      dismissHover = dismissPreview;
    });
    card.addEventListener('pointerleave', () => {
      if (dismissHover === dismissPreview) dismissHover = undefined;
      dismissPreview();
    });
    card.addEventListener('focusout', (event) => {
      if (!pinned && !card.contains(event.relatedTarget as Node) && !card.matches(':hover')) reveal(false);
    });
    toggle.addEventListener('click', () => {
      const isOpen = toggle.getAttribute('aria-expanded') === 'true';
      pinned = !isOpen;
      reveal(pinned);
    });
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !details.inert) {
        pinned = false;
        toggle.focus();
        reveal(false);
      }
    });
    grid.append(card);
  });
}

function initContactForm(): void {
  const form = document.getElementById('contact-form') as HTMLFormElement | null;
  const feedback = document.getElementById('contact-feedback');
  const submitBtn = document.getElementById('contact-submit') as HTMLButtonElement | null;

  if (!form || !feedback || !submitBtn) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending...';
    feedback.textContent = '';

    try {
      const encoded = new URLSearchParams();
      formData.forEach((value, key) => {
        encoded.append(key, String(value));
      });

      if (import.meta.env.DEV) throw new Error('Form submission requires hosting');
      const response = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: encoded.toString(),
      });
      if (!response.ok) {
        throw new Error('Form submission failed');
      }

      feedback.textContent = 'Message sent.';
      form.reset();
    } catch {
      feedback.textContent = 'Your message could not be sent. Try again or use the email link.';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send message';
    }
  });
}

function initFooter(): void {
  const canvas = document.getElementById('footer-physics-canvas') as HTMLCanvasElement | null;
  const stage = document.getElementById('footer-physics-stage');

  if (canvas && stage) {
    initFooterPlayground(canvas, stage);
  }
}

function boot(): void {
  initNavDrawer();
  const projectModal = initProjectModal(PROJECTS);
  initHero(projectModal.openProjectByIndex);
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
