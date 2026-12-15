export interface HeroSlide {
  id: number;
  src: string;
  alt: string;
  label: string;
  caption: string;
}

export interface MarqueeTile {
  label: string;
  category: string;
  icon: 'medspa' | 'shield' | 'funnel' | 'flow' | 'cloud' | 'web' | 'ai' | 'video';
  tone: 'blue' | 'orange' | 'titanium';
  phase: 'up' | 'down';
}

export interface ProjectCaseStudy {
  id: string;
  category: string;
  shortTitle: string;
  badgeLine1: string;
  badgeLine2: string;
  title: string;
  image: string;
  heroBackdrop: string;
  imageAlt: string;
  year: string;
  organization: string;
  role: string;
  summary: string;
  challenge: string;
  solution: string;
  outcomes: string[];
  stack: string[];
}

export interface ServiceCardData {
  id: string;
  side: 'left' | 'right';
  title: string;
  description: string;
  pills: Array<{
    label: string;
    tone: 'orange' | 'blue';
    angle: number;
  }>;
}

export type ArchiveTile =
  | {
      kind: 'image';
      id: string;
      src: string;
      alt: string;
      caption: string;
      tx: number;
      ty: number;
      rot: number;
    }
  | {
      kind: 'credential';
      id: string;
      issuer: string;
      title: string;
      detail: string;
      year: string;
      accent: 'orange' | 'blue' | 'titanium';
      tx: number;
      ty: number;
      rot: number;
    };

export const PROFILE = {
  fullName: 'John Rey E. Valdez Jr.',
  wordmark: 'john rey.',
  heroTitle: 'JOHN REY',
  email: 'johnrey.e.valdezjr@gmail.com',
  linkedin: 'https://www.linkedin.com/in/JohnReyValdez',
  linkedinHandle: '@JohnReyValdez',
  resumePdf: '/assets/John-Rey-Valdez-Resume-2026.pdf',
  portrait: '/assets/portrait.jpg',
  location: 'PH · GLOBAL REMOTE',
  bioSentences: [
    'IT professional and Virtual Executive Assistant with hands-on experience in workflow automation, system integration, and digital operations across Power Platform, GoHighLevel, and AI tools.',
    'I build practical automations, manage team operations, and produce on-brand digital content that removes manual work and helps businesses grow efficiently.',
  ],
};

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 1,
    src: '/assets/hero-watch-graphite.jpg',
    alt: 'Dark-graphite studio macro of an oversized precision mechanical timepiece',
    label: '01 · WORKFLOW AUTOMATION',
    caption: 'Aesthoria GHL & Netlify Funnel',
  },
  {
    id: 2,
    src: '/assets/real-hero-5.jpg',
    alt: 'Multi-track post-production video timeline and automated media QA engine',
    label: '02 · BUSINESS OPERATIONS',
    caption: 'AI Video Production Pipeline',
  },
  {
    id: 3,
    src: '/assets/real-proj-3.jpg',
    alt: 'Live telemetry and global ticket routing analytics display',
    label: '03 · SYSTEMS INTEGRATION',
    caption: 'Global Case Dispatcher System',
  },
  {
    id: 4,
    src: '/assets/real-hero-3.jpg',
    alt: 'Software engineering workspace running enterprise license automation workflows',
    label: '04 · EXECUTIVE OPERATIONS',
    caption: 'Software License Management App',
  },
  {
    id: 5,
    src: '/assets/real-hero-4.jpg',
    alt: 'Enterprise cloud server racks and structured patch cabling in a dark data center',
    label: '05 · AI AGENT SYSTEMS',
    caption: 'Teams Identity & AI Support Agent',
  },
];

export const MARQUEE_TILES: MarqueeTile[] = [
  { label: 'Aesthoria Med Spa', category: 'DIGITAL OPS & VEA', icon: 'medspa', tone: 'titanium', phase: 'up' },
  { label: 'Trend Micro', category: 'GLOBAL SERVICE DESK', icon: 'shield', tone: 'orange', phase: 'down' },
  { label: 'GoHighLevel', category: 'CRM & DM FUNNELS', icon: 'funnel', tone: 'blue', phase: 'up' },
  { label: 'Power Platform', category: 'ENTERPRISE FLOWS', icon: 'flow', tone: 'titanium', phase: 'down' },
  { label: 'Microsoft Azure', category: 'CLOUD & HYBRID AD', icon: 'cloud', tone: 'blue', phase: 'up' },
  { label: 'Netlify', category: 'WEB & WEBHOOKS', icon: 'web', tone: 'orange', phase: 'down' },
  { label: 'Claude Code', category: 'AI SKILLS & OPS', icon: 'ai', tone: 'titanium', phase: 'up' },
  { label: 'HyperFrames', category: 'VIDEO PIPELINE', icon: 'video', tone: 'orange', phase: 'down' },
];

export const PROJECTS: ProjectCaseStudy[] = [
  {
    id: 'aesthoria-ghl-funnel',
    category: 'Workflow Automation',
    shortTitle: 'Aesthoria GHL Funnel',
    badgeLine1: 'CRM &',
    badgeLine2: 'FUNNELS',
    title: 'Aesthoria GHL & Netlify Funnel',
    image: '/assets/real-proj-1.jpg',
    heroBackdrop: '/assets/hero-watch-graphite.jpg',
    imageAlt: 'Analytics dashboard showing live conversion funnel and automated CRM lead intake',
    year: '2026',
    organization: 'Aesthoria Med Spa',
    role: 'Digital Ops & Automation',
    summary:
      'End-to-end lead capture, Netlify booking funnels, and GoHighLevel CRM automation guiding social and web leads straight to booked consultations.',
    challenge:
      'Incoming inquiries across Instagram DMs, Facebook, weekly promos, and landing pages required manual follow-up, causing slow response times and dropped consultation bookings.',
    solution:
      'Engineered GoHighLevel workflows with contact tagging, keyword-triggered IG/FB DM replies, consult-intake flows, and SMS/email nurture sequences. Deployed fast Netlify booking pages, flash-sale event pages, and a "Join The List" funnel wired to GHL via Netlify Forms webhooks.',
    outcomes: [
      'Automated instant lead tagging and multi-channel SMS/email follow-up.',
      'Connected Netlify booking & flash-sale pages directly to GHL pipelines via webhooks.',
      'Documented reusable AI skills and SOPs for booking-lead outreach (Ageless AI) and team handoffs.',
    ],
    stack: ['GoHighLevel', 'Netlify Forms', 'Webhooks', 'Ageless AI', 'Moxie', 'HTML/CSS'],
  },
  {
    id: 'ai-video-pipeline',
    category: 'Business Operations',
    shortTitle: 'AI Video Pipeline',
    badgeLine1: 'AI VIDEO',
    badgeLine2: 'PIPELINE',
    title: 'AI Video Production Pipeline',
    image: '/assets/real-hero-5.jpg',
    heroBackdrop: '/assets/real-hero-5.jpg',
    imageAlt: 'Multi-track video editing timeline with timecode markers, clips, and synchronized audio waveforms',
    year: '2026',
    organization: 'Aesthoria Med Spa',
    role: 'Content & AI Systems',
    summary:
      'An AI-assisted short-form video engine automating transcription, word-edge cuts, captions, motion graphics, cover design, and Python QA checks.',
    challenge:
      'Producing consistent weekly Instagram Reels, TikToks, Stories, and carousels to strict brand guidelines was bottlenecked by repetitive manual editing and QA.',
    solution:
      'Built a repeatable production pipeline combining Claude Code, HyperFrames, and FFmpeg for local speech-to-text transcription, clean word-edge cuts, on-brand motion graphics, and covers, validated by automated Python quality checks before owner approval.',
    outcomes: [
      'Delivered end-to-end Reels, Stories, carousels, covers, and captions on a set weekly schedule.',
      'Standardized visual QA with automated Python checks prior to owner review.',
      'Coordinated approvals and publishing dates across Slack Lists and Metricool.',
    ],
    stack: ['Claude Code', 'HyperFrames', 'FFmpeg', 'Python', 'Canva', 'Metricool'],
  },
  {
    id: 'global-case-dispatcher',
    category: 'Systems Integration',
    shortTitle: 'Global Case Dispatcher',
    badgeLine1: 'ENTERPRISE',
    badgeLine2: 'ROUTING',
    title: 'Global Case Dispatcher System',
    image: '/assets/real-proj-3.jpg',
    heroBackdrop: '/assets/real-proj-3.jpg',
    imageAlt: 'Dark telemetry monitor charting real-time global ticket dispatch load and response metrics',
    year: '2025',
    organization: 'Trend Micro · GSD',
    role: 'Junior Automation Engineer',
    summary:
      'Automated Global Service Desk ticket routing engine assigning global IT cases by engineer shift schedule and technical skill set.',
    challenge:
      'First-line global support queues required manual triage across time zones and specializations, delaying first-response times and creating uneven engineer workloads.',
    solution:
      'Developed an automated Case Dispatcher using Power Apps, CodeApps, and Power Automate to route incoming support tickets dynamically, paired with an integrated management dashboard to edit shift schedules and reassign engineers in real time.',
    outcomes: [
      'Automated ticket distribution based on live schedules and skill-set rules.',
      'Empowered shift leads with a single dashboard for instant schedule and queue adjustments.',
      'Accelerated daily Global Service Desk case turnaround across worldwide users.',
    ],
    stack: ['Power Apps', 'CodeApps', 'Power Automate', 'Dataverse', 'Microsoft Azure'],
  },
  {
    id: 'software-license-app',
    category: 'Executive Assistance',
    shortTitle: 'Software License Ops',
    badgeLine1: 'POWER',
    badgeLine2: 'PLATFORM',
    title: 'Software License Management App',
    image: '/assets/real-proj-4.jpg',
    heroBackdrop: '/assets/real-hero-3.jpg',
    imageAlt: 'Operator coordinating enterprise license requests and team Slack workflows across laptop and mobile',
    year: '2025',
    organization: 'Trend Micro · GSD',
    role: 'Junior Automation Engineer',
    summary:
      'Model-driven Power Apps platform syncing YouTrack ticket data to a live monitoring dashboard with automated license lifecycle alerts.',
    challenge:
      'Tracking enterprise software license assignments, renewals, and revocations across ticketing tools was fragmented and risked unused seats or missed expirations.',
    solution:
      'Upgraded the GSD software license management application with Power Apps model-driven apps and custom pages. Integrated Power Automate with YouTrack APIs to stream ticket data into a central monitoring dashboard with automated assignment, expiration, and revocation notifications.',
    outcomes: [
      'Unified license requests and seat tracking into a live Power Apps monitoring interface.',
      'Eliminated manual status chasing via automated assignment, expiration, and revocation alerts.',
      'Bridged YouTrack API ticket records cleanly into enterprise IT workflows.',
    ],
    stack: ['Power Apps', 'Power Automate', 'YouTrack API', 'Dataverse', 'Power BI'],
  },
  {
    id: 'teams-identity-ai-agent',
    category: 'AI Agent Systems',
    shortTitle: 'Identity & AI Agent',
    badgeLine1: 'IDENTITY &',
    badgeLine2: 'AI AGENT',
    title: 'Teams Identity Verification & AI Agent',
    image: '/assets/real-hero-4.jpg',
    heroBackdrop: '/assets/real-hero-4.jpg',
    imageAlt: 'Enterprise server racks and structured patch cabling powering hybrid Azure AD and AI support agents',
    year: '2025',
    organization: 'Trend Micro · GSD',
    role: 'Support Analyst & Engineer',
    summary:
      'Instant Workday/Azure identity verification inside Microsoft Teams paired with Dify & Copilot Studio AI agents wired to Atlassian knowledge bases.',
    challenge:
      'Password resets and Tier-1 IT queries required analysts to jump between Workday, Azure AD, and Atlassian docs to verify callers and look up remediation steps.',
    solution:
      'Built a Microsoft Teams & Power Automate verification tool pulling live user profiles from Workday and Azure APIs for fast, secure identity checks, and deployed internal AI troubleshooting agents using Dify and Microsoft 365 Copilot Studio connected to Atlassian knowledge bases.',
    outcomes: [
      'Cut identity verification friction during high-volume password reset operations.',
      'Connected Atlassian knowledge bases directly to conversational AI support agents.',
      'Reduced repetitive Tier-1 lookups for global IT support analysts.',
    ],
    stack: ['Microsoft Teams', 'Power Automate', 'Workday API', 'Azure API', 'Dify', 'Copilot Studio'],
  },
];

export const SERVICES: ServiceCardData[] = [
  {
    id: 'ghl-crm',
    side: 'left',
    title: 'GHL & CRM Automation',
    description:
      'End-to-end GoHighLevel pipelines, lead-capture forms, contact tagging, keyword-triggered Instagram/Facebook DM replies, consult-intake flows, and SMS/email nurture sequences built to convert leads into booked clients.',
    pills: [
      { label: 'GoHighLevel', tone: 'orange', angle: -5 },
      { label: 'DM Triggers', tone: 'blue', angle: 4 },
      { label: 'SMS Nurture', tone: 'orange', angle: -3 },
      { label: 'Lead Tagging', tone: 'blue', angle: 6 },
      { label: 'Ageless AI', tone: 'orange', angle: -4 },
      { label: 'Moxie Sync', tone: 'blue', angle: 3 },
    ],
  },
  {
    id: 'workflow-automation',
    side: 'right',
    title: 'Workflow & Enterprise Automation',
    description:
      'Practical system integrations across Microsoft Power Platform, REST APIs, webhooks, and AI agents that eliminate repetitive manual tasks and keep operations moving without bottlenecks.',
    pills: [
      { label: 'Power Apps', tone: 'blue', angle: -4 },
      { label: 'Power Automate', tone: 'orange', angle: 5 },
      { label: 'Dataverse', tone: 'blue', angle: -6 },
      { label: 'REST Webhooks', tone: 'orange', angle: 3 },
      { label: 'Dify Agents', tone: 'blue', angle: -3 },
      { label: 'Copilot Studio', tone: 'orange', angle: 5 },
    ],
  },
  {
    id: 'global-it-support',
    side: 'left',
    title: 'Global IT & Cloud Support',
    description:
      'Battle-tested Global Service Desk operations across Microsoft Azure and on-premises environments — user account administration, distribution lists, software license management, and escalated incident resolution.',
    pills: [
      { label: 'Microsoft Azure', tone: 'orange', angle: 4 },
      { label: 'Account Admin', tone: 'blue', angle: -5 },
      { label: 'License Ops', tone: 'orange', angle: 3 },
      { label: 'Network Security', tone: 'blue', angle: -4 },
      { label: 'YouTrack / Jira', tone: 'orange', angle: 6 },
      { label: 'Virtual Machines', tone: 'blue', angle: -3 },
    ],
  },
  {
    id: 'web-dev-funnels',
    side: 'right',
    title: 'Web Development & Funnels',
    description:
      'Fast, high-converting booking pages, flash-sale event pages, and lead funnels hosted on Netlify with webhook integrations, backed by solid HTML/CSS, Laravel, MySQL, and Git fundamentals.',
    pills: [
      { label: 'Netlify', tone: 'blue', angle: -5 },
      { label: 'Booking Funnels', tone: 'orange', angle: 4 },
      { label: 'HTML & CSS', tone: 'blue', angle: -3 },
      { label: 'Laravel', tone: 'orange', angle: 6 },
      { label: 'Netlify Forms', tone: 'blue', angle: -4 },
      { label: 'GitHub', tone: 'orange', angle: 3 },
    ],
  },
  {
    id: 'ai-video-social',
    side: 'left',
    title: 'AI Video & Social Production',
    description:
      'Automated short-form video pipelines using Claude Code, HyperFrames, and FFmpeg — handling transcription, clean word-edge cuts, captions, motion graphics, covers, and Python QA for Instagram and TikTok.',
    pills: [
      { label: 'HyperFrames', tone: 'orange', angle: -4 },
      { label: 'FFmpeg', tone: 'blue', angle: 5 },
      { label: 'Claude Code', tone: 'orange', angle: -6 },
      { label: 'Reels & TikTok', tone: 'blue', angle: 4 },
      { label: 'Python QA', tone: 'orange', angle: -3 },
      { label: 'Metricool', tone: 'blue', angle: 5 },
    ],
  },
  {
    id: 'exec-team-ops',
    side: 'right',
    title: 'Executive & Team Operations',
    description:
      'Structured day-to-day remote operations through Slack Lists, editorial calendars, shared operating manuals, reusable AI skills, and clear SOPs so teams execute consistently every week.',
    pills: [
      { label: 'Slack Lists', tone: 'blue', angle: 4 },
      { label: 'SOP Manuals', tone: 'orange', angle: -5 },
      { label: 'Custom AI Skills', tone: 'blue', angle: 3 },
      { label: 'Content QA', tone: 'orange', angle: -4 },
      { label: 'Google Workspace', tone: 'blue', angle: 6 },
      { label: 'Obsidian', tone: 'orange', angle: -3 },
    ],
  },
];

export interface RoleSkillCert {
  index: string;
  roleSkill: string;
  domain: string;
  summary: string;
  certTitle: string;
  issuer: string;
  issued: string;
  credentialId?: string;
  skills: string[];
  verifyUrl: string;
  accent: 'orange' | 'blue' | 'titanium';
}

export const LINKEDIN_CERTS_URL =
  'https://www.linkedin.com/in/johnreyvaldez/details/certifications/';

export const ROLE_SKILL_CERTS: RoleSkillCert[] = [
  {
    index: '01',
    roleSkill: 'Network Security & Firewalls',
    domain: 'SECURITY & INFRASTRUCTURE',
    summary: 'Securing enterprise networks, firewall rules, access controls, and threat defense.',
    certTitle: 'Network Security',
    issuer: 'Cisco Learning and Certifications',
    issued: 'Issued Jan 2025',
    skills: ['Network Security', 'Firewalls', 'Access Control'],
    verifyUrl: LINKEDIN_CERTS_URL,
    accent: 'blue',
  },
  {
    index: '02',
    roleSkill: 'Enterprise Network Defense',
    domain: 'IT SPECIALIST',
    summary: 'Verified security posture auditing, vulnerability mitigation, and perimeter defense.',
    certTitle: 'IT Specialist - Network Security',
    issuer: 'Certiport · A Pearson Vue Business',
    issued: 'Issued Dec 2024',
    skills: ['Networking', 'Network Security', 'Security Ops'],
    verifyUrl: LINKEDIN_CERTS_URL,
    accent: 'orange',
  },
  {
    index: '03',
    roleSkill: 'Data Protection & Encryption',
    domain: 'DATA SECURITY',
    summary: 'Protecting sensitive business and client data across cloud CRMs and web apps.',
    certTitle: 'Data Security',
    issuer: 'Cisco Learning and Certifications',
    issued: 'Issued Nov 2024',
    credentialId: 'VX5G94NS9TKO',
    skills: ['Data Security', 'Encryption', 'Compliance'],
    verifyUrl: LINKEDIN_CERTS_URL,
    accent: 'titanium',
  },
  {
    index: '04',
    roleSkill: 'Python Data & QA Automation',
    domain: 'SCRIPTING & QA',
    summary: 'Building structured Python pipelines, webhook parsers, and automated media QA checks.',
    certTitle: 'Python Data Structures',
    issuer: 'University of Michigan',
    issued: 'Issued Oct 2024',
    credentialId: 'WSD3L1BVM8ZY',
    skills: ['Python', 'Data Structures', 'Automation'],
    verifyUrl: LINKEDIN_CERTS_URL,
    accent: 'orange',
  },
  {
    index: '05',
    roleSkill: 'Workflow Scripting & APIs',
    domain: 'PROGRAMMING',
    summary: 'Connecting REST APIs, webhooks, GHL flows, and AI tools with clean scripting.',
    certTitle: 'Programming for Everybody (Getting Started with Python)',
    issuer: 'University of Michigan',
    issued: 'Issued Oct 2024',
    credentialId: 'LMERGA4AEGH6',
    skills: ['Python', 'Scripting', 'API Workflows'],
    verifyUrl: LINKEDIN_CERTS_URL,
    accent: 'blue',
  },
  {
    index: '06',
    roleSkill: 'Core IT & Systems Architecture',
    domain: 'ENTERPRISE FOUNDATIONS',
    summary: 'Bridging cloud SaaS, databases, and internal operations for reliable daily delivery.',
    certTitle: 'Information Technology Fundamentals',
    issuer: 'IBM',
    issued: 'Issued Jun 2024',
    skills: ['IT Fundamentals', 'Systems', 'Cloud Ops'],
    verifyUrl: LINKEDIN_CERTS_URL,
    accent: 'titanium',
  },
  {
    index: '07',
    roleSkill: 'System Admin & Azure / Hybrid AD',
    domain: 'CLOUD & INFRASTRUCTURE',
    summary: 'Managing global accounts, distribution lists, software licensing, and IT infrastructure.',
    certTitle: 'System Administration and IT Infrastructure Services',
    issuer: 'Google',
    issued: 'Issued Dec 2023',
    credentialId: 'LXAMUEDTL28R',
    skills: ['SysAdmin', 'IT Infrastructure', 'Technical Support'],
    verifyUrl: LINKEDIN_CERTS_URL,
    accent: 'blue',
  },
  {
    index: '08',
    roleSkill: 'OS Power User & Permissions',
    domain: 'SYSTEMS OPERATIONS',
    summary: 'Command-line administration, file permissions, virtual machines, and rapid triage.',
    certTitle: 'Operating Systems and You: Becoming a Power User',
    issuer: 'Google',
    issued: 'Issued Nov 2023',
    credentialId: '36A9B5ULV9ZE',
    skills: ['OS Administration', 'Technical Support', 'File Permissions'],
    verifyUrl: LINKEDIN_CERTS_URL,
    accent: 'orange',
  },
  {
    index: '09',
    roleSkill: 'Computer Networking & Tech Support',
    domain: 'GLOBAL SERVICE DESK',
    summary: 'First-line global troubleshooting, TCP/IP diagnostics, and cross-team escalation.',
    certTitle: 'The Bits and Bytes of Computer Networking',
    issuer: 'Google',
    issued: 'Issued Mar 2023',
    credentialId: '97RTDZ46CZP5',
    skills: ['Computer Networking', 'Technical Support', 'Diagnostics'],
    verifyUrl: LINKEDIN_CERTS_URL,
    accent: 'titanium',
  },
];

export const ARCHIVE_TILES: ArchiveTile[] = [
  {
    kind: 'image',
    id: 'arch-1',
    src: '/assets/real-arch-1.jpg',
    alt: 'Brushed titanium hex nut and gear emblem 3D render',
    caption: 'INDUSTRIAL GEAR SYSTEM',
    tx: -31,
    ty: -23,
    rot: -6,
  },
  {
    kind: 'credential',
    id: 'cred-cisco',
    issuer: 'CISCO',
    title: 'Network & Data Security',
    detail: 'Cisco Certified · Network Security & Data Security',
    year: '2024 – 2025',
    accent: 'blue',
    tx: -20,
    ty: -29,
    rot: 3,
  },
  {
    kind: 'image',
    id: 'arch-2',
    src: '/assets/real-arch-2.jpg',
    alt: 'Glowing steel-blue cybersecurity shield and network nodes 3D render',
    caption: 'NETWORK & DATA SECURITY',
    tx: 31,
    ty: -23,
    rot: 6,
  },
  {
    kind: 'credential',
    id: 'cred-certiport',
    issuer: 'CERTIPORT · PEARSON VUE',
    title: 'IT Specialist: Network Security',
    detail: 'Verified IT Specialist Credential',
    year: 'DEC 2024',
    accent: 'orange',
    tx: -33,
    ty: 2,
    rot: -4,
  },
  {
    kind: 'credential',
    id: 'cred-bsit',
    issuer: 'ISABELA STATE UNIVERSITY',
    title: 'B.S. Information Technology',
    detail: 'Main Campus · Capstone: Secured Bioset (ChaCha20-Poly1305)',
    year: '2021 – 2025',
    accent: 'titanium',
    tx: 0,
    ty: 0,
    rot: 0,
  },
  {
    kind: 'credential',
    id: 'cred-google',
    issuer: 'GOOGLE CERTIFICATES (×4)',
    title: 'SysAdmin & IT Infrastructure',
    detail: 'SysAdmin, OS Power User, Networking & Tech Support',
    year: '2023',
    accent: 'blue',
    tx: 33,
    ty: 2,
    rot: 4,
  },
  {
    kind: 'image',
    id: 'arch-3',
    src: '/assets/real-arch-3.jpg',
    alt: 'Isometric dark-mode analytics dashboard prism with orange metrics',
    caption: 'TELEMETRY & DASHBOARDS',
    tx: -31,
    ty: 24,
    rot: -5,
  },
  {
    kind: 'credential',
    id: 'cred-ibm-umich',
    issuer: 'IBM & UNIV. OF MICHIGAN',
    title: 'Python & IT Fundamentals',
    detail: 'IT Fundamentals (IBM) · Python & Data Structures (UMich)',
    year: '2024',
    accent: 'orange',
    tx: 20,
    ty: -29,
    rot: -3,
  },
  {
    kind: 'image',
    id: 'arch-4',
    src: '/assets/real-arch-4.jpg',
    alt: 'Machined aluminum precision control dial with forged orange accent',
    caption: 'PRECISION AUTOMATION',
    tx: 31,
    ty: 24,
    rot: 6,
  },
];
