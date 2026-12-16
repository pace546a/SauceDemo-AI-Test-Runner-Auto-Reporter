import { google } from 'googleapis';
import { config } from '../config/env';

export interface TestCaseRow {
  rowNumber: number;
  testId: string;
  module: string;
  scenario: string;
  preCondition: string;
  testSteps: string;
  testData: string;
  expectedResult: string;
  runFlag: string;
}

export interface TestResultUpdate {
  status: 'PASS' | 'FAIL' | 'SKIPPED';
  actualResult: string;
  aiRootCause?: string;
  evidenceLink?: string;
}

export class SheetsService {
  private sheets;

  constructor() {
    const auth = new google.auth.GoogleAuth({
      keyFile: config.googleCredentialsPath,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    this.sheets = google.sheets({ version: 'v4', auth });
  }

  async getRunnableTestCases(): Promise<TestCaseRow[]> {
    const range = `${config.sheetTabName}!A2:M100`;
    const response = await this.sheets.spreadsheets.values.get({
      spreadsheetId: config.sheetId,
      range,
    });

    const rows = response.data.values || [];
    const testCases: TestCaseRow[] = [];

    rows.forEach((row, index) => {
      const runFlag = (row[7] || '').trim().toUpperCase();
      if (row[0] && runFlag === 'YES') {
        testCases.push({
          rowNumber: index + 2, // แถวที่ 1 คือ Header
          testId: row[0] || '',
          module: row[1] || '',
          scenario: row[2] || '',
          preCondition: row[3] || '',
          testSteps: row[4] || '',
          testData: row[5] || '',
          expectedResult: row[6] || '',
          runFlag,
        });
      }
    });

    return testCases;
  }

  async updateTestResult(rowNumber: number, result: TestResultUpdate): Promise<void> {
    const timestamp = new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' });
    const range = `${config.sheetTabName}!I${rowNumber}:M${rowNumber}`;

    await this.sheets.spreadsheets.values.update({
      spreadsheetId: config.sheetId,
      range,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[
          result.status,
          result.actualResult,
          result.aiRootCause || '-',
          result.evidenceLink || '-',
          timestamp,
        ]],
      },
    });
  }
}