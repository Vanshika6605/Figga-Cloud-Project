import dotenv from 'dotenv';

dotenv.config();

const toNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const env = {
  port: toNumber(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/frigga-lite',
  jwtSecret: process.env.JWT_SECRET || 'frigga-lite-dev-secret-change-in-prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  checkIntervalCron: process.env.CHECK_INTERVAL_CRON || '*/1 * * * *',
  costIntervalCron: process.env.COST_INTERVAL_CRON || '*/5 * * * *',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
};
