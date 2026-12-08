import { BRAND_CONFIG, NEXUS_MODEL_TIERS } from '../shared/brand.js';

export { BRAND_CONFIG };

export const ASSETS = Object.freeze({
  heroWorkspace: '/src/assets/images/hero_nexus_workspace_1796704205036.jpg',
  documentIntel: '/src/assets/images/showcase_document_intel_1796704203405.jpg',
  agentOrchestration: '/src/assets/images/showcase_agent_orchestration_1796704204212.jpg',
  memberAvatar: '/src/assets/images/avatar_nexus_member_1796704204564.jpg',
});

export const MODELS = NEXUS_MODEL_TIERS;

export const THINKING_LEVELS = [
  { id: 'LOW', label: 'Fast (Low)' },
  { id: 'MEDIUM', label: 'Balanced (Medium)' },
  { id: 'HIGH', label: 'Deep (High)' },
];

export const AGENT_OPTIONS = [
  { id: 'general', name: 'Armx Assistant', tagline: 'General chat, calculation & workspace tools' },
  { id: 'research', name: 'Research Analyst', tagline: 'Web-grounded synthesis & source citations' },
  { id: 'architect', name: 'Code Architect', tagline: 'Debugging, architecture & code review' },
  { id: 'writer', name: 'Editorial Strategist', tagline: 'Executive prose, articles & messaging' },
  { id: 'analyst', name: 'Document Analyst', tagline: 'Data extraction & structured reports' },
  { id: 'planner', name: 'Execution Planner', tagline: 'Project breakdowns & task scheduling' },
];

export const WRITING_TYPES = [
  { id: 'blog_post', label: 'Blog Article' },
  { id: 'email', label: 'Professional Email' },
  { id: 'technical_doc', label: 'Technical Document' },
  { id: 'product_description', label: 'Product Description' },
  { id: 'social_post', label: 'Social Post' },
  { id: 'cover_letter', label: 'Resume / Cover Letter' },
  { id: 'rewrite', label: 'Content Rewrite' },
  { id: 'grammar', label: 'Grammar & Clarity Edit' },
  { id: 'summarize', label: 'Executive Summary' },
  { id: 'translate', label: 'Translation' },
];

export const SUGGESTED_PROMPTS = [
  'Analyze the tradeoffs between event-driven queues and direct REST calls for a multi-tenant SaaS.',
  'Calculate the monthly SaaS runway if starting cash is $420,000, burn is $38,500, and MRR grows 8% from $14,000.',
  'Create 5 prioritized tasks in my Task Planner to launch an API documentation portal in 2 weeks.',
  'Draft a concise stakeholder memo summarizing Q4 architecture stabilization priorities.',
];
