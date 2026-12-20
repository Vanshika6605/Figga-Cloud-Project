import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .optional()
  .default('true')
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    const normalized = val.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
    return val;
  })
  .pipe(z.boolean({ message: 'Must be true or false' }));

const envSchema = z.object({
  MONGODB_URI: z.string().trim().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  JWT_EXPIRES_IN: z.string().trim().min(1).default('1d'),
  CLIENT_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  ENABLE_WORKER: booleanFromEnv,
  LLM_PROVIDER: z.string().trim().optional(),
  LLM_API_KEY: z.string().trim().optional(),
  LLM_MODEL: z.string().trim().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || 'ENV'}: ${issue.message}`)
    .join('\n');
  process.stderr.write(`Invalid environment configuration:\n${details}\n`);
  process.exit(1);
}

/**
 * Validated, immutable application configuration loaded from process.env.
 */
export const env = Object.freeze(parsed.data);
