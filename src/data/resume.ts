export interface ProjectCaseStudy {
  id: string;
  category: string;
  shortTitle: string;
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
  tools: string[];
}

export const PROFILE = {
  fullName: 'John Rey E. Valdez Jr.',
  wordmark: 'john rey.',
  heroTitle: 'JOHN REY',
  email: 'johnrey.e.valdezjr@gmail.com',
  linkedin: 'https://www.linkedin.com/in/JohnReyValdez',
  linkedinHandle: '@JohnReyValdez',
  resumePdf: '/assets/John-Rey-Valdez-Resume-2026.pdf',
  portrait: '/assets/portrait-studio.png',
  location: 'PH · GLOBAL REMOTE',
  bioSentences: [
    'I build workflows in Power Platform and GoHighLevel to route support tickets, track software licenses, and follow up with leads.',
    'I also manage day-to-day operations and produce digital content as a Virtual Executive Assistant.',
  ],
};

export const PLATFORMS = [
  'GoHighLevel', 'Power Platform', 'Microsoft Azure', 'Netlify', 'Claude Code', 'HyperFrames',
];

export const PROJECTS: ProjectCaseStudy[] = [
  {
    id: 'aesthoria-ghl-funnel',
    category: 'Workflow Automation',
    shortTitle: 'Aesthoria GHL Funnel',
    title: 'Aesthoria GHL & Netlify Funnel',
    image: '/assets/real-proj-1.jpg',
    heroBackdrop: '/assets/hero-watch-graphite.jpg',
    imageAlt: 'Laptop displaying charts on an analytics dashboard',
    year: '2026',
    organization: 'Aesthoria Med Spa',
    role: 'Digital Ops & Automation',
    summary:
      'Netlify booking pages and GoHighLevel workflows that capture inquiries and follow up with people who request a consultation.',
    challenge:
      'Incoming inquiries across Instagram DMs, Facebook, weekly promos, and landing pages required manual follow-up, causing slow response times and dropped consultation bookings.',
    solution:
      'Built GoHighLevel workflows with contact tagging, keyword-triggered IG/FB DM replies, consult-intake flows, and SMS/email nurture sequences. Published Netlify booking pages, flash-sale event pages, and a "Join The List" funnel wired to GHL via Netlify Forms webhooks.',
    outcomes: [
      'Automated lead tagging and multi-channel SMS/email follow-up.',
      'Connected Netlify booking & flash-sale pages directly to GHL pipelines via webhooks.',
      'Documented reusable AI skills and SOPs for booking-lead outreach (Ageless AI) and team handoffs.',
    ],
    stack: ['GoHighLevel', 'Netlify Forms', 'Webhooks', 'Ageless AI', 'Moxie', 'HTML/CSS'],
  },
  {
    id: 'ai-video-pipeline',
    category: 'Business Operations',
    shortTitle: 'AI Video Pipeline',
    title: 'AI Video Production Pipeline',
    image: '/assets/real-hero-5.jpg',
    heroBackdrop: '/assets/real-hero-5.jpg',
    imageAlt: 'Video editor showing several tracks of clips and audio',
    year: '2026',
    organization: 'Aesthoria Med Spa',
    role: 'Content & AI Systems',
    summary:
      'A short-form video workflow that uses AI for transcription and automates cuts at word boundaries, captions, motion graphics, covers, and quality checks.',
    challenge:
      'Weekly Reels, TikToks, Stories, and carousels required repetitive editing and review to meet brand guidelines.',
    solution:
      'Used Claude Code, HyperFrames, and FFmpeg to transcribe audio locally, cut clips at word boundaries, and prepare graphics and covers. Python checks ran before owner approval.',
    outcomes: [
      'Delivered Reels, Stories, carousels, covers, and captions each week.',
      'Standardized visual QA with automated Python checks prior to owner review.',
      'Coordinated approvals and publishing dates across Slack Lists and Metricool.',
    ],
    stack: ['Claude Code', 'HyperFrames', 'FFmpeg', 'Python', 'Canva', 'Metricool'],
  },
  {
    id: 'global-case-dispatcher',
    category: 'Systems Integration',
    shortTitle: 'Global Case Dispatcher',
    title: 'Global Case Dispatcher System',
    image: '/assets/real-proj-3.jpg',
    heroBackdrop: '/assets/real-proj-3.jpg',
    imageAlt: 'Monitor displaying line graphs and system charts',
    year: '2025',
    organization: 'Trend Micro · GSD',
    role: 'Junior Automation Engineer',
    summary:
      'A Global Service Desk tool that assigns IT tickets based on shift schedules and engineering skills.',
    challenge:
      'First-line global support queues required manual triage across time zones and specializations, delaying first-response times and creating uneven engineer workloads.',
    solution:
      'Built the dispatcher with Power Apps, CodeApps, and Power Automate. Shift leads could edit schedules and reassign tickets from one dashboard.',
    outcomes: [
      'Automated ticket distribution based on live schedules and skill-set rules.',
      'Gave shift leads one place to adjust schedules and queues.',
      'Reduced the time spent routing daily support cases.',
    ],
    stack: ['Power Apps', 'CodeApps', 'Power Automate', 'Dataverse', 'Microsoft Azure'],
  },
  {
    id: 'software-license-app',
    category: 'Executive Assistance',
    shortTitle: 'Software License Ops',
    title: 'Software License Management App',
    image: '/assets/real-proj-4.jpg',
    heroBackdrop: '/assets/real-hero-3.jpg',
    imageAlt: 'Person using a laptop and phone at a desk',
    year: '2025',
    organization: 'Trend Micro · GSD',
    role: 'Junior Automation Engineer',
    summary:
      'A Power Apps dashboard that tracks software licenses from YouTrack tickets and sends alerts for assignments, expirations, and revocations.',
    challenge:
      'Tracking enterprise software license assignments, renewals, and revocations across ticketing tools was fragmented and risked unused seats or missed expirations.',
    solution:
      'Upgraded the GSD software license management application with Power Apps model-driven apps and custom pages. Integrated Power Automate with YouTrack APIs to stream ticket data into a central monitoring dashboard with automated assignment, expiration, and revocation notifications.',
    outcomes: [
      'Unified license requests and seat tracking into a live Power Apps monitoring interface.',
      'Sent assignment, expiration, and revocation alerts automatically.',
      'Pulled ticket records into the dashboard through the YouTrack API.',
    ],
    stack: ['Power Apps', 'Power Automate', 'YouTrack API', 'Dataverse', 'Power BI'],
  },
  {
    id: 'teams-identity-ai-agent',
    category: 'AI Agent Systems',
    shortTitle: 'Identity & AI Agent',
    title: 'Teams Identity Verification & AI Agent',
    image: '/assets/real-hero-4.jpg',
    heroBackdrop: '/assets/real-hero-4.jpg',
    imageAlt: 'Server racks with bundled network cables',
    year: '2025',
    organization: 'Trend Micro · GSD',
    role: 'Support Analyst & Engineer',
    summary:
      'A Microsoft Teams identity check using Workday and Azure, plus support agents that look up answers in Atlassian.',
    challenge:
      'Password resets and Tier-1 IT queries required analysts to jump between Workday, Azure AD, and Atlassian docs to verify callers and look up remediation steps.',
    solution:
      'Built a Microsoft Teams & Power Automate verification tool pulling live user profiles from Workday and Azure APIs for fast, secure identity checks, and deployed internal AI troubleshooting agents using Dify and Microsoft 365 Copilot Studio connected to Atlassian knowledge bases.',
    outcomes: [
      'Let support analysts check a caller\'s identity inside Teams during password resets.',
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
      'I set up GoHighLevel forms, contact tagging, Instagram and Facebook replies, and follow-ups by text and email.',
    tools: ['GoHighLevel', 'DM Triggers', 'SMS Nurture', 'Lead Tagging', 'Ageless AI', 'Moxie Sync'],
  },
  {
    id: 'workflow-automation',
    side: 'right',
    title: 'Workflow & Enterprise Automation',
    description:
      'I connect Power Platform, APIs, webhooks, and support agents so data moves between tools with less manual entry.',
    tools: ['Power Apps', 'Power Automate', 'Dataverse', 'REST Webhooks', 'Dify Agents', 'Copilot Studio'],
  },
  {
    id: 'global-it-support',
    side: 'left',
    title: 'Global IT & Cloud Support',
    description:
      'I administer accounts, distribution lists, and software licenses in Azure and on-premises environments, and resolve escalated support cases.',
    tools: ['Microsoft Azure', 'Account Admin', 'License Ops', 'Network Security', 'YouTrack / Jira', 'Virtual Machines'],
  },
  {
    id: 'web-dev-funnels',
    side: 'right',
    title: 'Web Development & Funnels',
    description:
      'I build booking pages, event pages, and lead forms on Netlify and connect them to other tools with webhooks.',
    tools: ['Netlify', 'Booking Funnels', 'HTML & CSS', 'Laravel', 'Netlify Forms', 'GitHub'],
  },
  {
    id: 'ai-video-social',
    side: 'left',
    title: 'AI Video & Social Production',
    description:
      'I use Claude Code, HyperFrames, and FFmpeg to transcribe, trim, caption, and review short videos for Instagram and TikTok.',
    tools: ['HyperFrames', 'FFmpeg', 'Claude Code', 'Reels & TikTok', 'Python QA', 'Metricool'],
  },
  {
    id: 'exec-team-ops',
    side: 'right',
    title: 'Executive & Team Operations',
    description:
      'I keep schedules, approvals, and handoffs in order with Slack Lists, editorial calendars, and shared procedures.',
    tools: ['Slack Lists', 'SOP Manuals', 'Custom AI Skills', 'Content QA', 'Google Workspace', 'Obsidian'],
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
  },
  {
    index: '02',
    roleSkill: 'Enterprise Network Defense',
    domain: 'IT SPECIALIST',
    summary: 'Reviewing network defenses and addressing vulnerabilities.',
    certTitle: 'IT Specialist - Network Security',
    issuer: 'Certiport · A Pearson Vue Business',
    issued: 'Issued Dec 2024',
    skills: ['Networking', 'Network Security', 'Security Ops'],
    verifyUrl: LINKEDIN_CERTS_URL,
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
  },
  {
    index: '04',
    roleSkill: 'Python Data & QA Automation',
    domain: 'SCRIPTING & QA',
    summary: 'Writing Python to parse webhooks and check media files.',
    certTitle: 'Python Data Structures',
    issuer: 'University of Michigan',
    issued: 'Issued Oct 2024',
    credentialId: 'WSD3L1BVM8ZY',
    skills: ['Python', 'Data Structures', 'Automation'],
    verifyUrl: LINKEDIN_CERTS_URL,
  },
  {
    index: '05',
    roleSkill: 'Workflow Scripting & APIs',
    domain: 'PROGRAMMING',
    summary: 'Using scripts to connect APIs, webhooks, GoHighLevel, and AI tools.',
    certTitle: 'Programming for Everybody (Getting Started with Python)',
    issuer: 'University of Michigan',
    issued: 'Issued Oct 2024',
    credentialId: 'LMERGA4AEGH6',
    skills: ['Python', 'Scripting', 'API Workflows'],
    verifyUrl: LINKEDIN_CERTS_URL,
  },
  {
    index: '06',
    roleSkill: 'Core IT & Systems Architecture',
    domain: 'ENTERPRISE FOUNDATIONS',
    summary: 'Working with cloud software, databases, and internal IT systems.',
    certTitle: 'Information Technology Fundamentals',
    issuer: 'IBM',
    issued: 'Issued Jun 2024',
    skills: ['IT Fundamentals', 'Systems', 'Cloud Ops'],
    verifyUrl: LINKEDIN_CERTS_URL,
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
  },
];
