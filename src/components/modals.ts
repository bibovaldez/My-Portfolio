import type { ProjectCaseStudy } from '../data/resume';

/**
 * Enables native <dialog> light-dismiss (clicking the ::backdrop outside the dialog box)
 * while preserving native Esc key handling.
 */
function attachBackdropDismiss(dialog: HTMLDialogElement): void {
  dialog.addEventListener('click', (event) => {
    const rect = dialog.getBoundingClientRect();
    const clickedInside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;

    if (!clickedInside) {
      dialog.close();
    }
  });
}

export function initNavDrawer(): void {
  const drawer = document.getElementById('nav-drawer') as HTMLDialogElement | null;
  const trigger = document.getElementById('menu-trigger');
  const closeBtn = document.getElementById('nav-drawer-close');

  if (!drawer || !trigger || !closeBtn) return;

  attachBackdropDismiss(drawer);

  trigger.addEventListener('click', () => {
    if (!drawer.open) {
      document.body.classList.add('is-modal-open');
      drawer.showModal();
    }
  });

  drawer.addEventListener('close', () => {
    document.body.classList.remove('is-modal-open');
  });

  closeBtn.addEventListener('click', () => {
    drawer.close();
  });

  drawer.querySelectorAll<HTMLAnchorElement>('.drawer-link').forEach((link) => {
    link.addEventListener('click', () => {
      drawer.close();
    });
  });
}

export interface ProjectModalController {
  openProjectByIndex: (index: number) => void;
}

export function initProjectModal(projects: ProjectCaseStudy[]): ProjectModalController {
  const modal = document.getElementById('project-modal') as HTMLDialogElement | null;
  const closeBtn = document.getElementById('project-modal-close');
  const nextBtn = document.getElementById('modal-next-project');

  const badgeEl = document.getElementById('modal-project-badge');
  const titleEl = document.getElementById('modal-project-title');
  const metaPillsEl = document.getElementById('modal-meta-pills');
  const imgEl = document.getElementById('modal-project-image') as HTMLImageElement | null;
  const summaryEl = document.getElementById('modal-project-summary');
  const challengeEl = document.getElementById('modal-project-challenge');
  const solutionEl = document.getElementById('modal-project-solution');
  const outcomesEl = document.getElementById('modal-project-outcomes');
  const stackEl = document.getElementById('modal-project-stack');
  const bodyEl = modal?.querySelector('.project-modal-body');

  let activeIndex = 0;

  function renderProject(index: number): void {
    const safeIndex = ((index % projects.length) + projects.length) % projects.length;
    activeIndex = safeIndex;
    const project = projects[safeIndex];

    if (badgeEl) {
      badgeEl.textContent = `CASE STUDY 0${safeIndex + 1} // ${project.badgeLine1} ${project.badgeLine2}`;
    }
    if (titleEl) {
      titleEl.textContent = project.title;
    }
    if (metaPillsEl) {
      metaPillsEl.innerHTML = '';
      [project.year, project.organization, project.role].forEach((val) => {
        const span = document.createElement('span');
        span.className = 'modal-meta-pill';
        span.textContent = val;
        metaPillsEl.appendChild(span);
      });
    }
    if (imgEl) {
      imgEl.src = project.image;
      imgEl.alt = project.imageAlt;
    }
    if (summaryEl) {
      summaryEl.textContent = project.summary;
    }
    if (challengeEl) {
      challengeEl.textContent = project.challenge;
    }
    if (solutionEl) {
      solutionEl.textContent = project.solution;
    }
    if (outcomesEl) {
      outcomesEl.innerHTML = '';
      project.outcomes.forEach((item) => {
        const li = document.createElement('li');
        li.textContent = item;
        outcomesEl.appendChild(li);
      });
    }
    if (stackEl) {
      stackEl.innerHTML = '';
      project.stack.forEach((tech) => {
        const pill = document.createElement('span');
        pill.className = 'modal-stack-pill';
        pill.textContent = tech;
        stackEl.appendChild(pill);
      });
    }
    if (bodyEl) {
      bodyEl.scrollTop = 0;
    }
  }

  if (modal) {
    attachBackdropDismiss(modal);
    modal.addEventListener('close', () => {
      document.body.classList.remove('is-modal-open');
    });
  }

  closeBtn?.addEventListener('click', () => {
    modal?.close();
  });

  nextBtn?.addEventListener('click', () => {
    renderProject(activeIndex + 1);
  });

  return {
    openProjectByIndex(index: number) {
      renderProject(index);
      if (modal && !modal.open) {
        document.body.classList.add('is-modal-open');
        modal.showModal();
      }
    },
  };
}
