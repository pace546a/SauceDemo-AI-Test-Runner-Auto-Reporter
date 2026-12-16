import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

function getEnv(key: string, defaultValue?: string): string {
  const value = process.env[key] || defaultValue;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export const config = {
  targetUrl: getEnv('TARGET_URL', 'https://www.saucedemo.com'),
  sheetId: getEnv('SHEET_ID'),
  sheetTabName: getEnv('SHEET_TAB_NAME', 'TestCases'),
  googleCredentialsPath: path.resolve(getEnv('GOOGLE_APPLICATION_CREDENTIALS', './credentials/service-account.json')),
  geminiApiKey: getEnv('GEMINI_API_KEY'),
  headless: process.env.HEADLESS === 'true',
};