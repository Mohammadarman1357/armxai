import crypto from 'node:crypto';
import { Type } from '@google/genai';
import { z } from 'zod';
import { getDb } from '../db/index.js';

// Safe recursive-descent math evaluator (no eval / Function)
function evaluateMathExpression(expr) {
  const cleaned = expr
    .replace(/\s+/g, '')
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/\be\b/gi, String(Math.E));

  if (!/^[0-9+\-*/^().,a-zA-Z]+$/.test(cleaned) || cleaned.length > 200) {
    throw new Error('Expression contains unsupported characters or is too long.');
  }

  let pos = 0;

  const peek = () => cleaned[pos] ?? '';
  const consume = () => cleaned[pos++] ?? '';

  function parseExpression() {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero.');
        left /= right;
      } else {
        left %= right;
      }
    }
    return left;
  }

  function parsePower() {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary() {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary() {
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (consume() !== ')') throw new Error('Unmatched parenthesis.');
      return val;
    }

    if (/[a-zA-Z]/.test(peek())) {
      let fnName = '';
      while (/[a-zA-Z]/.test(peek())) fnName += consume();
      if (consume() !== '(') throw new Error(`Expected '(' after ${fnName}.`);
      const args = [parseExpression()];
      while (peek() === ',') {
        consume();
        args.push(parseExpression());
      }
      if (consume() !== ')') throw new Error(`Expected ')' after arguments to ${fnName}.`);
      switch (fnName.toLowerCase()) {
        case 'sqrt':
          return Math.sqrt(args[0]);
        case 'abs':
          return Math.abs(args[0]);
        case 'round':
          return Math.round(args[0]);
        case 'floor':
          return Math.floor(args[0]);
        case 'ceil':
          return Math.ceil(args[0]);
        case 'log':
          return Math.log(args[0]);
        case 'log10':
          return Math.log10(args[0]);
        case 'sin':
          return Math.sin(args[0]);
        case 'cos':
          return Math.cos(args[0]);
        case 'tan':
          return Math.tan(args[0]);
        case 'min':
          return Math.min(...args);
        case 'max':
          return Math.max(...args);
        default:
          throw new Error(`Unsupported math function: ${fnName}`);
      }
    }

    let numStr = '';
    while (/[0-9.]/.test(peek())) numStr += consume();
    if (!numStr) throw new Error('Unexpected token in expression.');
    const num = Number(numStr);
    if (!Number.isFinite(num)) throw new Error('Invalid number in expression.');
    return num;
  }

  const result = parseExpression();
  if (pos !== cleaned.length || !Number.isFinite(result)) {
    throw new Error('Could not parse mathematical expression.');
  }
  return result;
}

export const TOOL_DECLARATIONS = [
  {
    name: 'calculate_expression',
    description:
      'Safely evaluate a mathematical expression (arithmetic, exponents, sqrt, log, trig, min/max) for exact numerical answers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        expression: {
          type: Type.STRING,
          description: 'Math expression, e.g. "(1450 * 0.18) + sqrt(144)"',
        },
      },
      required: ['expression'],
    },
  },
  {
    name: 'search_user_documents',
    description:
      'Search the authenticated user uploaded documents and extracted summaries by keyword.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Keyword or phrase to search inside the user uploaded documents.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'create_user_tasks',
    description:
      'Create one or more structured tasks in the user Task Planner when the user asks to plan, schedule, or save action items.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tasks: {
          type: Type.ARRAY,
          description: 'Up to 8 actionable tasks to add to the user Task Planner.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Concise actionable task title.' },
              description: { type: Type.STRING, description: 'Brief context or acceptance criteria.' },
              priority: { type: Type.STRING, description: 'low, medium, or high' },
              category: { type: Type.STRING, description: 'Category such as Engineering, Study, or Operations' },
            },
            required: ['title'],
          },
        },
      },
      required: ['tasks'],
    },
  },
  {
    name: 'save_user_memory',
    description:
      'Store a helpful long-term user preference, style instruction, or recurring project fact when the user asks to remember something.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description: 'One of: preference, context, project, style',
        },
        content: {
          type: Type.STRING,
          description: 'Concise factual statement to remember for future sessions.',
        },
      },
      required: ['category', 'content'],
    },
  },
  {
    name: 'save_workspace_item',
    description:
      'Save an important note, summary, code snippet, or research brief into the user Saved Items library.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Short descriptive title.' },
        type: {
          type: Type.STRING,
          description: 'One of: writing, note, code, research, summary',
        },
        content: { type: Type.STRING, description: 'Markdown content to save.' },
      },
      required: ['title', 'type', 'content'],
    },
  },
];

const calcSchema = z.object({ expression: z.string().min(1).max(200) });
const docSearchSchema = z.object({ query: z.string().min(1).max(160) });
const createTasksToolSchema = z.object({
  tasks: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        description: z.string().trim().max(1000).optional().default(''),
        priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
        category: z.string().trim().max(60).optional().default('Agent Plan'),
      }),
    )
    .min(1)
    .max(8),
});
const saveMemoryToolSchema = z.object({
  category: z.enum(['preference', 'context', 'project', 'style']).catch('context'),
  content: z.string().trim().min(2).max(500),
});
const saveItemToolSchema = z.object({
  title: z.string().trim().min(1).max(200),
  type: z.enum(['writing', 'note', 'code', 'research', 'summary']).catch('note'),
  content: z.string().trim().min(1).max(30000),
});

export async function executeRegisteredTool(toolName, rawArgs, context) {
  const db = await getDb();

  try {
    switch (toolName) {
      case 'calculate_expression': {
        const parsed = calcSchema.parse(rawArgs);
        const value = evaluateMathExpression(parsed.expression);
        return {
          ok: true,
          output: { expression: parsed.expression, result: value },
        };
      }

      case 'search_user_documents': {
        const parsed = docSearchSchema.parse(rawArgs);
        const files = await db.listFiles(context.userId);
        const needle = parsed.query.toLowerCase();
        const matches = files
          .filter(
            (f) =>
              f.originalName.toLowerCase().includes(needle) ||
              f.summary.toLowerCase().includes(needle) ||
              f.extractedText.toLowerCase().includes(needle),
          )
          .slice(0, 5)
          .map((f) => {
            const idx = f.extractedText.toLowerCase().indexOf(needle);
            const snippet =
              idx >= 0
                ? f.extractedText.slice(Math.max(0, idx - 140), idx + 320)
                : f.extractedText.slice(0, 320);
            return {
              fileId: f.id,
              fileName: f.originalName,
              summary: f.summary,
              excerpt: snippet,
            };
          });
        return {
          ok: true,
          output: { query: parsed.query, matchCount: matches.length, matches },
        };
      }

      case 'create_user_tasks': {
        const parsed = createTasksToolSchema.parse(rawArgs);
        const now = new Date().toISOString();
        const created = await db.createTasksBatch(
          parsed.tasks.map((t) => ({
            id: crypto.randomUUID(),
            userId: context.userId,
            title: t.title,
            description: t.description,
            priority: t.priority,
            status: 'todo',
            dueDate: null,
            category: t.category,
            planGroup: 'AI Agent',
            createdAt: now,
            updatedAt: now,
          })),
        );
        return {
          ok: true,
          output: {
            createdCount: created.length,
            tasks: created.map((t) => ({ id: t.id, title: t.title, priority: t.priority })),
          },
        };
      }

      case 'save_user_memory': {
        if (!context.memoryEnabled) {
          return {
            ok: false,
            output: null,
            error: 'AI Memory is currently disabled in user settings.',
          };
        }
        const parsed = saveMemoryToolSchema.parse(rawArgs);
        const now = new Date().toISOString();
        const mem = await db.createMemory({
          id: crypto.randomUUID(),
          userId: context.userId,
          category: parsed.category,
          content: parsed.content,
          source: 'agent',
          enabled: true,
          createdAt: now,
          updatedAt: now,
        });
        return {
          ok: true,
          output: { id: mem.id, category: mem.category, content: mem.content },
        };
      }

      case 'save_workspace_item': {
        const parsed = saveItemToolSchema.parse(rawArgs);
        const item = await db.createSavedItem({
          id: crypto.randomUUID(),
          userId: context.userId,
          title: parsed.title,
          type: parsed.type,
          content: parsed.content,
          tags: ['agent-saved'],
          createdAt: new Date().toISOString(),
        });
        return {
          ok: true,
          output: { id: item.id, title: item.title, type: item.type },
        };
      }

      default:
        return {
          ok: false,
          output: null,
          error: `Tool '${toolName}' is not registered on the server.`,
        };
    }
  } catch (err) {
    return {
      ok: false,
      output: null,
      error: err instanceof Error ? err.message : 'Tool execution failed validation.',
    };
  }
}
