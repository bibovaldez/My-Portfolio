import './styles/tokens.css';
import './styles/layout.css';

import { PROJECTS, ARCHIVE_TILES } from './data/resume';
import { initNavDrawer, initProjectModal } from './components/modals';
import { initFooterPlayground } from './physics/footerPlayground';

interface CapabilityDomain {
  id: string;
  tabLabel: string;
  title: string;
  description: string;
  tools: string[];
}

const CAPABILITY_DOMAINS: CapabilityDomain[] = [
  {
    id: 'ghl-crm',
    tabLabel: 'GHL & CRM',
    title: 'Lead capture, automated nurture, and booking pipelines.',
    description:
      'I build GoHighLevel workflows that tag incoming leads, reply to Instagram and Facebook DMs automatically, route consult intake forms, and send SMS/email sequences that convert inquiries into booked appointments.',
    tools: [
      'GoHighLevel (GHL)',
      'Lead-Capture Forms',
      'IG / FB DM Automation',
      'SMS & Email Sequences',
      'Contact Tagging',
      'Ageless AI',
      'Moxie Booking',
    ],
  },
  {
    id: 'power-azure',
    tabLabel: 'Power Platform & Azure',
    title: 'Enterprise workflow automation and global IT operations.',
    description:
      'Hands-on Global Service Desk and automation engineering experience across Microsoft Azure and on-premises environments — from case routing and license governance to AI troubleshooting bots.',
    tools: [
      'Power Apps',
      'Power Automate',
      'Power BI & Dataverse',
      'Microsoft Azure',
      'On-Premises AD & DLs',
      'Dify & Copilot Studio',
      'Jira & YouTrack APIs',
      'Software Licensing',
    ],
  },
  {
    id: 'web-funnels',
    tabLabel: 'Web & Funnels',
    title: 'Fast landing pages wired directly to your CRM.',
    description:
      'I design, build, and maintain responsive booking pages, flash-sale event pages, and lead funnels deployed on Netlify — with Netlify Forms posting clean payloads straight into GoHighLevel via webhooks.',
    tools: [
      'Netlify',
      'Netlify Forms & Webhooks',
      'HTML / CSS / TypeScript',
      'Laravel & MySQL',
      'Git & GitHub',
      'Landing & Event Funnels',
      'Click-to-Text Booking',
    ],
  },
  {
    id: 'ai-media-ops',
    tabLabel: 'AI Media & Ops',
    title: 'Repeatable content pipelines and calm team execution.',
    description:
      'Built an AI-assisted video production pipeline using Claude Code, HyperFrames, FFmpeg, and Python QA checks for Instagram and TikTok, alongside Slack Lists schedules, SOPs, and team handoff manuals.',
    tools: [
      'Claude Code & Custom Skills',
      'HyperFrames',
      'FFmpeg & Whisper STT',
      'Python QA Scripting',
      'Canva & CapCut',
      'Instagram Reels & TikTok',
      'Slack Lists & SOPs',
      'Google Workspace & Obsidian',
    ],
  },
];

/* ==========================================================================
   1. HERO SHOWCASE (USER-CONTROLLED, ZERO UNPROMPTED MOTION)
   ========================================================================== */
function initHeroShowcase(): void {
  const imgEl = document.getElementById('hero-showcase-img') as HTMLImageElement | null;
  const labelEl = document.getElementById('hero-showcase-label');
  const orgEl = document.getElementById('hero-showcase-org');
  const tabsEl = document.getElementById('hero-showcase-tabs');
  if (!imgEl || !tabsEl) return;

  const featured = PROJECTS.slice(0, 4);
  let activeIdx = 0;

  tabsEl.innerHTML = '';
  const buttons: HTMLButtonElement[] = featured.map((proj, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `showcase-tab${idx === 0 ? ' is-active' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
    btn.innerHTML = `
      <span class="showcase-tab-num">0${idx + 1}</span>
      <span class="showcase-tab-title">${proj.badgeLine1} ${proj.badgeLine2}</span>
    `;
    btn.addEventListener('click', () => selectSlide(idx));
    tabsEl.appendChild(btn);
    return btn;
  });

  function selectSlide(idx: number): void {
    if (idx === activeIdx) return;
    activeIdx = idx;
    const item = featured[idx];

    buttons.forEach((b, i) => {
      const on = i === idx;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    imgEl!.classList.add('is-switching');
    window.setTimeout(() => {
      imgEl!.src = item.image;
      imgEl!.alt = item.imageAlt;
      if (labelEl) labelEl.textContent = `0${idx + 1} · ${item.title}`;
      if (orgEl) orgEl.textContent = `${item.organization} · ${item.year}`;
      imgEl!.classList.remove('is-switching');
    }, 110);
  }
}

/* ==========================================================================
   2. SELECTED WORK — APPLE MOMENTUM-PROJECTED CAROUSEL
   ========================================================================== */
function projectMomentum(velocityPxPerSec: number, decelerationRate = 0.996): number {
  return ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

function initWorkSection(openProjectByIndex: (index: number) => void): void {
  const track = document.getElementById('projects-track');
  const prevBtn = document.getElementById('projects-prev');
  const nextBtn = document.getElementById('projects-next');
  if (!track) return;

  track.innerHTML = '';
  PROJECTS.forEach((project, idx) => {
    const card = document.createElement('article');
    card.className = 'work-card';
    card.innerHTML = `
      <div class="work-card-media">
        <img src="${project.image}" alt="${project.imageAlt}" loading="lazy" decoding="async" />
      </div>
      <div class="work-card-body">
        <span class="work-card-meta">${project.organization} · ${project.year}</span>
        <h3 class="work-card-title">${project.title}</h3>
        <p class="work-card-summary">${project.summary}</p>
        <button type="button" class="work-card-action" data-project-index="${idx}">
          Read case study <span aria-hidden="true">→</span>
        </button>
      </div>
    `;
    track.appendChild(card);
  });

  track.querySelectorAll<HTMLButtonElement>('.work-card-action').forEach((btn) => {
    btn.addEventListener('click', () => {
      openProjectByIndex(Number(btn.dataset.projectIndex ?? 0));
    });
  });

  // Smooth spring-like scroll step via Prev/Next buttons
  let settleRaf = 0;
  function animateScrollTo(targetLeft: number): void {
    cancelAnimationFrame(settleRaf);
    const maxScroll = Math.max(0, track!.scrollWidth - track!.clientWidth);
    const clamped = Math.max(0, Math.min(maxScroll, targetLeft));

    const step = () => {
      const diff = clamped - track!.scrollLeft;
      if (Math.abs(diff) < 0.8) {
        track!.scrollLeft = clamped;
        return;
      }
      track!.scrollLeft += diff * 0.16;
      settleRaf = requestAnimationFrame(step);
    };
    settleRaf = requestAnimationFrame(step);
  }

  const getStepWidth = () => {
    const card = track.querySelector<HTMLElement>('.work-card');
    return card ? card.offsetWidth + 20 : 480;
  };

  prevBtn?.addEventListener('click', () => {
    animateScrollTo(track.scrollLeft - getStepWidth());
  });

  nextBtn?.addEventListener('click', () => {
    animateScrollTo(track.scrollLeft + getStepWidth());
  });

  // Direct 1:1 desktop pointer drag with Apple momentum projection on release
  let dragging = false;
  let startX = 0;
  let startScroll = 0;
  const samples: Array<{ x: number; t: number }> = [];

  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    cancelAnimationFrame(settleRaf);
    dragging = true;
    startX = e.clientX;
    startScroll = track.scrollLeft;
    samples.length = 0;
    samples.push({ x: e.clientX, t: performance.now() });
    track.classList.add('is-dragging');
    track.setPointerCapture(e.pointerId);
  });

  track.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    track.scrollLeft = startScroll - dx;
    const now = performance.now();
    samples.push({ x: e.clientX, t: now });
    if (samples.length > 6) samples.shift();
  });

  const endDrag = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    track.classList.remove('is-dragging');
    try {
      track.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (samples.length >= 2) {
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dtSec = Math.max((last.t - first.t) / 1000, 0.016);
      const velocityPxPerSec = (first.x - last.x) / dtSec; // scroll direction
      if (Math.abs(velocityPxPerSec) > 120) {
        const projected = track.scrollLeft + projectMomentum(velocityPxPerSec, 0.994);
        animateScrollTo(projected);
      }
    }
  };

  track.addEventListener('pointerup', endDrag);
  track.addEventListener('pointercancel', endDrag);
}

/* ==========================================================================
   3. SEGMENTED CAPABILITIES PANEL (INTERRUPTIBLE SLIDING INDICATOR)
   ========================================================================== */
function initCapabilitiesSection(): void {
  const tabsContainer = document.getElementById('capability-tabs');
  const indicator = document.getElementById('capability-indicator');
  const panel = document.getElementById('capability-panel');
  if (!tabsContainer || !indicator || !panel) return;

  let activeIdx = 0;
  const tabBtns: HTMLButtonElement[] = CAPABILITY_DOMAINS.map((domain, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `segmented-tab${idx === 0 ? ' is-active' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
    btn.textContent = domain.tabLabel;
    btn.addEventListener('click', () => activateTab(idx));
    tabsContainer.appendChild(btn);
    return btn;
  });

  function positionIndicator(idx: number): void {
    const btn = tabBtns[idx];
    if (!btn) return;
    indicator!.style.width = `${btn.offsetWidth}px`;
    indicator!.style.transform = `translateX(${btn.offsetLeft - 5}px)`;
  }

  function renderPanel(idx: number): void {
    const domain = CAPABILITY_DOMAINS[idx];
    panel!.innerHTML = `
      <div>
        <h3 class="cap-panel-title">${domain.title}</h3>
        <p class="cap-panel-desc">${domain.description}</p>
      </div>
      <div class="cap-tools-wrap">
        <span class="cap-tools-label">Core Stack</span>
        <div class="cap-tools-list">
          ${domain.tools.map((t) => `<span class="cap-tool-chip">${t}</span>`).join('')}
        </div>
      </div>
    `;
  }

  function activateTab(idx: number): void {
    activeIdx = idx;
    tabBtns.forEach((b, i) => {
      const on = i === idx;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    positionIndicator(idx);
    renderPanel(idx);
  }

  renderPanel(0);
  requestAnimationFrame(() => positionIndicator(0));
  window.addEventListener('resize', () => positionIndicator(activeIdx), { passive: true });
}

/* ==========================================================================
   4. CREDENTIALS & EDUCATION GRID
   ========================================================================== */
function initCredentialsSection(): void {
  const grid = document.getElementById('credentials-grid');
  if (!grid) return;

  const creds = ARCHIVE_TILES.filter((t) => t.kind === 'credential');
  grid.innerHTML = creds
    .map(
      (c) => `
      <article class="surface-card cred-card">
        <div>
          <span class="cred-issuer">${c.issuer}</span>
          <h3 class="cred-title">${c.title}</h3>
          <p class="cred-detail">${c.detail}</p>
        </div>
        <span class="cred-year">${c.year}</span>
      </article>
    `
    )
    .join('');
}

/* ==========================================================================
   5. CONTACT FORM (NETLIFY FORMS + INLINE VALIDATION)
   ========================================================================== */
function initContactForm(): void {
  const form = document.getElementById('contact-form') as HTMLFormElement | null;
  const feedback = document.getElementById('contact-feedback');
  const submitBtn = document.getElementById('contact-submit') as HTMLButtonElement | null;
  if (!form || !feedback || !submitBtn) return;

  const requiredFields = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[required]');
  requiredFields.forEach((field) => {
    field.addEventListener('input', () => {
      if (field.checkValidity()) {
        field.classList.remove('is-invalid');
      }
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    let firstInvalid: HTMLElement | null = null;

    requiredFields.forEach((field) => {
      const valid = field.checkValidity() && field.value.trim().length > 0;
      field.classList.toggle('is-invalid', !valid);
      if (!valid && !firstInvalid) firstInvalid = field;
    });

    if (firstInvalid) {
      feedback.textContent = 'Please complete the highlighted fields before sending.';
      feedback.className = 'form-feedback is-error';
      (firstInvalid as HTMLElement).focus();
      return;
    }

    const formData = new FormData(form);
    const name = String(formData.get('name') ?? '').trim();

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending...';
    feedback.textContent = '';
    feedback.className = 'form-feedback';

    try {
      const encoded = new URLSearchParams();
      formData.forEach((value, key) => encoded.append(key, String(value)));

      await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: encoded.toString(),
      }).catch(() => {
        // Local dev preview fallback
      });

      feedback.textContent = `Thanks${name ? `, ${name}` : ''}. Your inquiry has been received — John Rey will reply shortly.`;
      feedback.className = 'form-feedback is-success';
      form.reset();
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send Inquiry';
    }
  });
}

/* ==========================================================================
   6. INTERACTIVE MECHANICAL LAB
   ========================================================================== */
function initLab(): void {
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
  initHeroShowcase();
  initWorkSection(projectModal.openProjectByIndex);
  initCapabilitiesSection();
  initCredentialsSection();
  initContactForm();
  initLab();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
