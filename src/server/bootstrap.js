import crypto from 'node:crypto';
import { hashPassword } from './auth/crypto.js';
import { getDb } from './db/index.js';
import { createDefaultAgents, createDefaultPlatformSettings } from './defaults.js';

export const DEFAULT_ADMIN_EMAIL = 'armantshirtdesign@gmail.com';

export function getConfiguredAdminEmail() {
  return (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
}

export async function bootstrapPlatform() {
  const db = await getDb();

  // 1. Seed platform settings idempotently & migrate legacy Nexus AI defaults
  const platformSettings = await db.getPlatformSettings();
  const patch = {};
  if (platformSettings.platformName === 'Nexus AI') {
    patch.platformName = 'Armx AI';
  }
  if (platformSettings.tagline === 'Intelligent Personal AI Agent Platform') {
    patch.tagline = 'Always Ready to Help.';
  }
  if (
    typeof platformSettings.aiConfig?.systemInstruction === 'string' &&
    platformSettings.aiConfig.systemInstruction.includes('Nexus AI')
  ) {
    patch.aiConfig = {
      ...platformSettings.aiConfig,
      systemInstruction: platformSettings.aiConfig.systemInstruction.replace(/Nexus AI/g, 'Armx AI'),
    };
  }
  if (platformSettings.aiConfig?.timeoutMs === 25000) {
    patch.aiConfig = {
      ...(patch.aiConfig || platformSettings.aiConfig),
      timeoutMs: 45000,
    };
  }
  if (
    Array.isArray(platformSettings.faqItems) &&
    platformSettings.faqItems.some(
      (f) => f.question?.includes('Nexus AI') || f.answer?.includes('Nexus AI'),
    )
  ) {
    patch.faqItems = platformSettings.faqItems.map((f) => ({
      ...f,
      question: f.question
        .replace(/a Nexus AI/g, 'an Armx AI')
        .replace(/Nexus AI/g, 'Armx AI'),
      answer: f.answer.replace(/Nexus AI/g, 'Armx AI'),
    }));
  }
  if (Object.keys(patch).length > 0) {
    await db.updatePlatformSettings(patch);
  }

  // 2. Seed initial AI agents only if none exist yet
  const existingAgents = await db.listAgents({ includeDisabled: true });
  if (existingAgents.length === 0) {
    const defaults = createDefaultAgents();
    for (const agent of defaults) {
      await db.upsertAgent(agent);
    }
  } else {
    // Ensure platform settings default agent remains valid
    const settings = await db.getPlatformSettings();
    if (!existingAgents.some((a) => a.id === settings.aiConfig?.defaultAgent)) {
      await db.updatePlatformSettings({
        aiConfig: {
          ...createDefaultPlatformSettings().aiConfig,
          ...settings.aiConfig,
          defaultAgent: existingAgents[0].id,
        },
      });
    }
  }

  // 3. Idempotent initial Super Admin bootstrap from env
  const adminEmail = getConfiguredAdminEmail();
  const initialPassword = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  const existingAdminCount = await db.countAdmins();
  const existingUser = await db.findUserByEmail(adminEmail);

  if (existingUser) {
    // Never overwrite existing admin password or credentials
    return;
  }

  if (existingAdminCount > 0) {
    // Another admin already exists; do not auto-create duplicate admins
    return;
  }

  if (initialPassword && initialPassword.length >= 8) {
    const now = new Date().toISOString();
    const adminId = crypto.randomUUID();
    await db.createUser({
      id: adminId,
      email: adminEmail,
      name: 'Mohammad Arman',
      passwordHash: hashPassword(initialPassword),
      role: 'admin',
      status: 'active',
      dailyLimit: null,
      monthlyLimit: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await db.getUserSettings(adminId);
    console.info(`[bootstrap] Initial Super Admin provisioned for ${adminEmail}.`);
  } else {
    console.info(
      `[bootstrap] No Super Admin account exists yet. Set ADMIN_INITIAL_PASSWORD or claim initial admin setup for ${adminEmail} in the UI.`,
    );
  }
}