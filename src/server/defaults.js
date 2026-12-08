export const DEFAULT_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/webp',
];

export const DEFAULT_FAQ_ITEMS = [
  {
    id: 'faq-workspace',
    question: 'What is included in an Armx AI personal workspace?',
    answer:
      'Every workspace includes multi-turn streaming AI chat, specialized agent modes, server-validated tool execution, document intelligence, the Writing Studio, the Task Planner, and user-controlled AI memory.',
    visible: true,
  },
  {
    id: 'faq-privacy',
    question: 'How are uploaded documents and conversations isolated?',
    answer:
      'All conversations, uploaded documents, tasks, saved items, and AI memories are strictly scoped to your authenticated account ID and isolated per user on the server.',
    visible: true,
  },
  {
    id: 'faq-developer',
    question: 'Who built and maintains Armx AI?',
    answer:
      'Armx AI was designed and developed by Mohammad Arman, a Full-Stack Developer specializing in modern web applications, SaaS architectures, and AI integration.',
    visible: true,
  },
];

export function createDefaultPlatformSettings() {
  return {
    id: 'global',
    platformName: 'Armx AI',
    tagline: 'Always Ready to Help.',
    maintenanceMode: false,
    registrationEnabled: true,
    defaultDailyLimit: 250,
    defaultMonthlyLimit: 5000,
    maxUploadBytes: 10 * 1024 * 1024,
    allowedMimeTypes: [...DEFAULT_ALLOWED_MIME_TYPES],
    aiConfig: {
      defaultModel: 'nexus-core',
      defaultThinkingLevel: 'MEDIUM',
      defaultAgent: 'general',
      systemInstruction:
        'You are Armx AI, a precise, helpful, and transparent personal AI agent. Prioritize accuracy, clear formatting, and concise reasoning.',
      streamingEnabled: true,
      maxRetries: 1,
      timeoutMs: 45000,
      maxOutputGuidance: 'Provide balanced, well-structured, comprehensive yet clear responses.',
    },
    faqItems: DEFAULT_FAQ_ITEMS.map((item) => ({ ...item })),
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultAgents() {
  const now = new Date().toISOString();
  return [
    {
      id: 'general',
      name: 'General Assistant',
      tagline: 'Balanced reasoning, Q&A, and daily workflow support',
      description:
        'Handles multi-turn conversations, synthesis, calculation, and workspace actions across chat, tasks, and documents.',
      systemInstruction:
        'Adapt cleanly to the user goal. Use tools when exact calculation, document lookup, task creation, or memory persistence adds concrete value.',
      allowedTools: [
        'calculate_expression',
        'search_user_documents',
        'create_user_tasks',
        'save_user_memory',
        'save_workspace_item',
      ],
      enabled: true,
      userAvailable: true,
      usageLimit: null,
      isDefault: true,
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'research',
      name: 'Research Agent',
      tagline: 'Web-grounded synthesis with cited sources',
      description:
        'Prioritizes verified evidence, comparative tables, and explicit citations using live web grounding and your uploaded files.',
      systemInstruction:
        'Focus on verifiable facts, structured comparisons, and cited sources. Distinguish clearly between verified claims and open questions.',
      allowedTools: ['googleSearch', 'search_user_documents', 'save_workspace_item'],
      enabled: true,
      userAvailable: true,
      usageLimit: null,
      isDefault: false,
      sortOrder: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'writer',
      name: 'Writing Agent',
      tagline: 'High-clarity prose, emails, and structured drafts',
      description:
        'Drafts, edits, and adapts articles, executive memos, and client communications with consistent voice and structure.',
      systemInstruction:
        'Write crisp, natural prose free of filler cliches. Match the requested audience, register, and length.',
      allowedTools: ['save_workspace_item', 'save_user_memory'],
      enabled: true,
      userAvailable: true,
      usageLimit: null,
      isDefault: false,
      sortOrder: 3,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'architect',
      name: 'Coding Agent',
      tagline: 'Architecture, debugging, and production-grade code',
      description:
        'Reviews codebases, diagnoses root causes, writes clean modules, and explains engineering tradeoffs clearly.',
      systemInstruction:
        'Provide production-quality code, explain architectural tradeoffs concisely, and highlight security or edge-case implications.',
      allowedTools: ['calculate_expression', 'save_workspace_item', 'create_user_tasks'],
      enabled: true,
      userAvailable: true,
      usageLimit: null,
      isDefault: false,
      sortOrder: 4,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'planner',
      name: 'Productivity & Task Agent',
      tagline: 'Project decomposition, study roadmaps, and task creation',
      description:
        'Breaks ambiguous goals into prioritized milestones and schedules directly into your Task Planner.',
      systemInstruction:
        'Decompose complex goals into actionable, realistic tasks with clear priorities and dependencies. Use create_user_tasks when the user asks to save or schedule tasks.',
      allowedTools: ['create_user_tasks', 'calculate_expression', 'save_user_memory'],
      enabled: true,
      userAvailable: true,
      usageLimit: null,
      isDefault: false,
      sortOrder: 5,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'analyst',
      name: 'Document & Data Analyst',
      tagline: 'Deep file extraction, structured tables, and metrics',
      description:
        'Cross-references uploaded documents, CSVs, and JSON datasets to extract key metrics, anomalies, and executive briefs.',
      systemInstruction:
        'Inspect uploaded documents carefully, use calculate_expression for numeric accuracy, and present structured findings in clean tables.',
      allowedTools: ['search_user_documents', 'calculate_expression', 'save_workspace_item'],
      enabled: true,
      userAvailable: true,
      usageLimit: null,
      isDefault: false,
      sortOrder: 6,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
