import { chromium, Browser, Page } from 'playwright';
import fs from 'fs';
import path from 'path';
import { config } from '../config/env';
import { TestCaseRow } from '../services/sheetsService';
import { AiPlannerService, PageElementHint, PlaywrightAction } from '../services/aiPlannerService';

export interface RunOutcome {
  passed: boolean;
  actualResult: string;
  aiRootCause?: string;
  screenshotPath?: string;
}

export class PlaywrightAiRunner {
  private browser: Browser | null = null;
  private aiPlanner: AiPlannerService;
  private screenshotsDir: string;

  constructor(aiPlanner: AiPlannerService) {
    this.aiPlanner = aiPlanner;
    this.screenshotsDir = path.resolve(process.cwd(), 'screenshots');
    if (!fs.existsSync(this.screenshotsDir)) {
      fs.mkdirSync(this.screenshotsDir, { recursive: true });
    }
  }

  async init(): Promise<void> {
    this.browser = await chromium.launch({
      headless: config.headless,
    });
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  private async extractPageElements(page: Page): Promise<PageElementHint[]> {
    return page.evaluate(() => {
      const selectorTargets = Array.from(
        document.querySelectorAll('input, button, select, textarea, a, [data-test]')
      );
      return selectorTargets.map((el) => {
        const htmlEl = el as HTMLElement;
        const inputEl = el as HTMLInputElement;
        return {
          tag: el.tagName.toLowerCase(),
          id: htmlEl.id || undefined,
          name: inputEl.name || undefined,
          placeholder: inputEl.placeholder || undefined,
          text: (htmlEl.innerText || '').trim().slice(0, 60) || undefined,
          dataTest: htmlEl.getAttribute('data-test') || undefined,
        };
      });
    });
  }

  private async executeActions(page: Page, actions: PlaywrightAction[]): Promise<string> {
    const executedSteps: string[] = [];

    for (const action of actions) {
      switch (action.type) {
        case 'goto': {
          const target = action.value || config.targetUrl;
          await page.goto(target, { waitUntil: 'domcontentloaded' });
          executedSteps.push(`เปิดหน้า ${target}`);
          break;
        }
        case 'fill': {
          if (!action.selector) throw new Error(`Missing selector for fill: ${action.description}`);
          await page.locator(action.selector).first().fill(action.value ?? '');
          executedSteps.push(`กรอก "${action.value ?? ''}" ที่ ${action.selector}`);
          break;
        }
        case 'click': {
          if (!action.selector) throw new Error(`Missing selector for click: ${action.description}`);
          await page.locator(action.selector).first().click();
          executedSteps.push(`คลิก ${action.selector}`);
          break;
        }
        case 'selectOption': {
          if (!action.selector) throw new Error(`Missing selector for selectOption: ${action.description}`);
          await page.locator(action.selector).first().selectOption(action.value ?? '');
          executedSteps.push(`เลือก "${action.value ?? ''}" จาก ${action.selector}`);
          break;
        }
        case 'assertUrl': {
          const expectedPart = action.urlContains || action.value || '';
          await page.waitForTimeout(300);
          const currentUrl = page.url();
          if (!currentUrl.includes(expectedPart)) {
            throw new Error(`URL ไม่ตรงคาดหวัง คาดว่ามี "${expectedPart}" แต่ได้ "${currentUrl}"`);
          }
          executedSteps.push(`ตรวจสอบ URL มี "${expectedPart}" สำเร็จ`);
          break;
        }
        case 'assertText': {
          const expectedText = action.textContains || action.value || '';
          const targetLocator = action.selector
            ? page.locator(action.selector).first()
            : page.locator('body');
          await targetLocator.waitFor({ state: 'visible', timeout: 7000 });
          const actualText = (await targetLocator.innerText()).trim();
          if (!actualText.includes(expectedText)) {
            throw new Error(
              `ข้อความไม่ตรงคาดหวัง คาดว่ามี "${expectedText}" แต่พบ "${actualText.slice(0, 150)}"`
            );
          }
          executedSteps.push(`พบข้อความ "${expectedText}" ตามคาดหวัง`);
          break;
        }
        case 'assertNotVisible': {
          if (!action.selector) {
            throw new Error(`Missing selector for assertNotVisible: ${action.description}`);
          }
          const isVisible = await page.locator(action.selector).first().isVisible();
          if (isVisible) {
            throw new Error(`Element "${action.selector}" ยังแสดงอยู่ ทั้งที่ไม่ควรแสดง`);
          }
          executedSteps.push(`ยืนยันว่า "${action.selector}" ไม่แสดงผลแล้ว`);
          break;
        }
      }
    }

    return executedSteps.join(' -> ');
  }

  async runTestCase(testCase: TestCaseRow): Promise<RunOutcome> {
    if (!this.browser) {
      await this.init();
    }

    const context = await this.browser!.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(10000);

    try {
      await page.goto(config.targetUrl, { waitUntil: 'domcontentloaded' });
      const pageElements = await this.extractPageElements(page);
      const actions = await this.aiPlanner.planTestActions(testCase, page.url(), pageElements);

      // หาก Test Case ต้องเริ่มจากสถานะ Login แล้ว ให้ทำ Login ด้วย standard_user เป็นจุดตั้งต้นอัตโนมัติ
      const needsLoggedInState =
        testCase.preCondition.includes('Login') && !testCase.preCondition.includes('เปิดหน้า https://www.saucedemo.com');

      if (needsLoggedInState) {
        await page.locator('[data-test="username"]').fill('standard_user');
        await page.locator('[data-test="password"]').fill('secret_sauce');
        await page.locator('[data-test="login-button"]').click();
        await page.waitForURL('**/inventory.html', { timeout: 8000 });

        // อัปเดต element ของหน้า inventory ให้ AI วางแผนต่อได้แม่นยำขึ้น
        const updatedElements = await this.extractPageElements(page);
        const postLoginActions = await this.aiPlanner.planTestActions(
          testCase,
          page.url(),
          updatedElements
        );
        const summary = await this.executeActions(page, postLoginActions);
        await context.close();
        return {
          passed: true,
          actualResult: `ผ่านการทดสอบ: ${summary}`,
        };
      }

      const summary = await this.executeActions(page, actions);
      await context.close();
      return {
        passed: true,
        actualResult: `ผ่านการทดสอบ: ${summary}`,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const safeFileName = `${testCase.testId}_${Date.now()}.png`;
      const screenshotPath = path.join(this.screenshotsDir, safeFileName);

      try {
        await page.screenshot({ path: screenshotPath, fullPage: true });
      } catch {
        // ข้ามหากถ่ายภาพหน้าจอไม่สำเร็จ
      }

      const aiRootCause = await this.aiPlanner.analyzeFailure(
        testCase,
        errorMessage,
        screenshotPath
      );

      await context.close();
      return {
        passed: false,
        actualResult: `ไม่ผ่าน: ${errorMessage}`,
        aiRootCause,
        screenshotPath,
      };
    }
  }
}