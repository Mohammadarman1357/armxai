import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please enter a valid email address').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(160),
  password: z.string().min(1, 'Password is required').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128, 'New password is too long'),
});

export const claimAdminSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please enter a valid email address').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
});

export const modelSchema = z
  .enum(['nexus-core', 'nexus-fast', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'])
  .transform((val) =>
    val === 'nexus-fast' || val === 'gemini-3.1-flash-lite' ? 'nexus-fast' : 'nexus-core',
  );
export const thinkingLevelSchema = z.enum(['LOW', 'MEDIUM', 'HIGH']);
export const agentModeSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid agent identifier');

export const settingsSchema = z.object({
  defaultModel: modelSchema,
  thinkingLevel: thinkingLevelSchema,
  systemPrompt: z.string().trim().min(1).max(4000),
  memoryEnabled: z.boolean(),
  theme: z.enum(['dark', 'light']),
});

export const chatRequestSchema = z.object({
  conversationId: z.string().trim().min(1).max(120).optional(),
  message: z.string().trim().min(1, 'Message cannot be empty').max(32000),
  model: modelSchema.optional(),
  thinkingLevel: thinkingLevelSchema.optional(),
  agentMode: agentModeSchema.optional(),
  enableWebSearch: z.boolean().optional(),
  enableTools: z.boolean().optional(),
  attachmentIds: z.array(z.string().trim().min(1).max(120)).max(5).optional(),
  editMessageId: z.string().trim().min(1).max(120).optional(),
  regenerateFromMessageId: z.string().trim().min(1).max(120).optional(),
  retryMessageId: z.string().trim().min(1).max(120).optional(),
});

export const updateConversationSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  pinned: z.boolean().optional(),
  model: modelSchema.optional(),
  agentMode: agentModeSchema.optional(),
});

export const messageFeedbackSchema = z.object({
  feedback: z.enum(['up', 'down']).nullable(),
});

export const reportContentSchema = z.object({
  messageId: z.string().trim().min(1).max(120).optional(),
  reason: z.string().trim().min(4, 'Please describe the issue').max(1000),
});

export const writingRequestSchema = z.object({
  type: z.enum([
    'blog_post',
    'email',
    'social_post',
    'product_description',
    'cover_letter',
    'rewrite',
    'grammar',
    'summarize',
    'translate',
    'technical_doc',
  ]),
  prompt: z.string().trim().min(3, 'Please provide instructions or source text').max(20000),
  tone: z.enum(['professional', 'executive', 'conversational', 'persuasive', 'concise', 'academic']),
  length: z.enum(['short', 'medium', 'long']),
  language: z.string().trim().min(2).max(40),
  model: modelSchema.optional(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(200),
  description: z.string().trim().max(2000).optional().default(''),
  priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
  status: z.enum(['todo', 'in_progress', 'done']).optional().default('todo'),
  dueDate: z.string().trim().max(40).nullable().optional().default(null),
  category: z.string().trim().min(1).max(60).optional().default('General'),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  status: z.enum(['todo', 'in_progress', 'done']).optional(),
  dueDate: z.string().trim().max(40).nullable().optional(),
  category: z.string().trim().min(1).max(60).optional(),
});

export const generateTasksSchema = z.object({
  goal: z.string().trim().min(4, 'Describe your project or study goal').max(4000),
  timeframe: z.string().trim().min(1).max(80).optional().default('1 week'),
  category: z.string().trim().min(1).max(60).optional().default('Project Plan'),
  saveDirectly: z.boolean().optional().default(true),
});

export const createMemorySchema = z.object({
  category: z.enum(['preference', 'context', 'project', 'style']),
  content: z.string().trim().min(2, 'Memory content is required').max(600),
  enabled: z.boolean().optional().default(true),
});

export const updateMemorySchema = z.object({
  category: z.enum(['preference', 'context', 'project', 'style']).optional(),
  content: z.string().trim().min(2).max(600).optional(),
  enabled: z.boolean().optional(),
});

export const createSavedItemSchema = z.object({
  title: z.string().trim().min(1).max(200),
  type: z.enum(['writing', 'note', 'code', 'research', 'summary']),
  content: z.string().trim().min(1).max(50000),
  tags: z.array(z.string().trim().min(1).max(40)).max(8).optional().default([]),
});

export const fileAnalyzeSchema = z.object({
  question: z.string().trim().min(2, 'Enter a question or analysis prompt').max(4000),
  mode: z.enum(['qa', 'summary', 'extract', 'report']).optional().default('qa'),
});

// Admin validation schemas
export const adminUpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  status: z.enum(['active', 'suspended', 'deactivated']).optional(),
  dailyLimit: z.number().int().min(1).max(100000).nullable().optional(),
  monthlyLimit: z.number().int().min(1).max(1000000).nullable().optional(),
});

export const adminUpsertAgentSchema = z.object({
  id: agentModeSchema.optional(),
  name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().min(2).max(180),
  description: z.string().trim().min(2).max(600),
  systemInstruction: z.string().trim().min(4).max(4000),
  allowedTools: z.array(z.string().trim().min(1).max(80)).max(12),
  enabled: z.boolean().default(true),
  userAvailable: z.boolean().default(true),
  usageLimit: z.number().int().min(1).max(100000).nullable().optional().default(null),
  isDefault: z.boolean().optional().default(false),
  sortOrder: z.number().int().min(0).max(999).optional().default(10),
});

export const adminAiConfigSchema = z.object({
  defaultModel: modelSchema,
  defaultThinkingLevel: thinkingLevelSchema,
  defaultAgent: agentModeSchema,
  systemInstruction: z.string().trim().min(4).max(4000),
  streamingEnabled: z.boolean(),
  maxRetries: z.number().int().min(0).max(4),
  timeoutMs: z.number().int().min(5000).max(120000),
  maxOutputGuidance: z.string().trim().min(4).max(400),
});

export const adminPlatformSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(60).optional(),
  tagline: z.string().trim().min(2).max(160).optional(),
  maintenanceMode: z.boolean().optional(),
  registrationEnabled: z.boolean().optional(),
  defaultDailyLimit: z.number().int().min(1).max(100000).optional(),
  defaultMonthlyLimit: z.number().int().min(1).max(1000000).optional(),
  maxUploadBytes: z.number().int().min(102400).max(52428800).optional(),
  allowedMimeTypes: z.array(z.string().trim().min(3).max(120)).min(1).max(30).optional(),
  faqItems: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        question: z.string().trim().min(3).max(300),
        answer: z.string().trim().min(3).max(2000),
        visible: z.boolean(),
      }),
    )
    .max(20)
    .optional(),
});

export const adminAnnouncementSchema = z.object({
  title: z.string().trim().min(2).max(120),
  message: z.string().trim().min(2).max(1000),
  type: z.enum(['info', 'warning', 'maintenance']).default('info'),
  active: z.boolean().default(true),
  audience: z.enum(['all', 'users', 'public']).default('all'),
});

export const adminInspectSchema = z.object({
  reason: z.string().trim().min(4, 'An audit reason is required to inspect user conversations').max(300),
});

export const adminReportUpdateSchema = z.object({
  status: z.enum(['open', 'reviewed', 'dismissed', 'action_taken']),
  notes: z.string().trim().max(1000).optional().default(''),
});
