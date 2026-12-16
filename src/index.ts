import { config } from './config/env';
import { SheetsService } from './services/sheetsService';
import { AiPlannerService } from './services/aiPlannerService';
import { PlaywrightAiRunner } from './runner/testRunner';

async function main() {
  console.log(`Starting AI Test Runner for ${config.targetUrl}...`);

  const sheetsService = new SheetsService();
  const aiPlanner = new AiPlannerService();
  const runner = new PlaywrightAiRunner(aiPlanner);

  const testCases = await sheetsService.getRunnableTestCases();
  console.log(`Found ${testCases.length} test case(s) with Run Flag = YES.`);

  if (testCases.length === 0) {
    console.log('No test cases to run. Exiting.');
    return;
  }

  await runner.init();

  try {
    for (const tc of testCases) {
      console.log(`\n[${tc.testId}] ${tc.scenario}`);
      const outcome = await runner.runTestCase(tc);

      await sheetsService.updateTestResult(tc.rowNumber, {
        status: outcome.passed ? 'PASS' : 'FAIL',
        actualResult: outcome.actualResult,
        aiRootCause: outcome.aiRootCause,
        evidenceLink: outcome.screenshotPath || '-',
      });

      console.log(`-> Status: ${outcome.passed ? 'PASS' : 'FAIL'}`);
    }
  } finally {
    await runner.close();
    console.log('\nAll done! Check your Google Sheet for updated results.');
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});