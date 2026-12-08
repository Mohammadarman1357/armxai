export const BRAND_CONFIG = Object.freeze({
  name: 'Armx AI',
  assistantName: 'Armx AI',
  developer: 'Mohammad Arman',
  developerCredit: 'Developed by Mohammad Arman.',
  tagline: 'Always Ready to Help.',
  description:
    'Personal AI Agent workspace for streaming chat, modular tool execution, document intelligence, writing studio, task planning, and controlled AI memory.',
  assistantGreeting:
    "Hello! I'm Armx AI, your intelligent AI workspace assistant, developed by Mohammad Arman.",
  studioReadyHeading: 'What would you like to work on?',
});

export const NEXUS_MODEL_TIERS = [
  {
    id: 'nexus-core',
    label: 'Armx Core',
    description: 'Balanced reasoning, tool orchestration, and code architecture',
  },
  {
    id: 'nexus-fast',
    label: 'Armx Fast',
    description: 'Low-latency responses for quick drafts, summaries, and Q&A',
  },
];

export function getNexusModelLabel(modelId) {
  if (modelId === 'nexus-fast') {
    return 'Armx Fast';
  }
  return 'Armx Core';
}

export function normalizePublicModelId(modelId) {
  if (modelId === 'nexus-fast') {
    return 'nexus-fast';
  }
  return 'nexus-core';
}
