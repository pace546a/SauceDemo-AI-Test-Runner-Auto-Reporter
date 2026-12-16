import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import { config } from '../config/env';
import { TestCaseRow } from './sheetsService';

export interface PlaywrightAction {
  type: 'goto' | 'fill' | 'click' | 'selectOption' | 'assertUrl' | 'assertText' | 'assertNotVisible';
  selector?: string;
  value?: string;
  urlContains?: string;
  textContains?: string;
  description: string;
}

export interface PageElementHint {
  tag: string;
  id?: string;
  name?: string;
  placeholder?: string;
  text?: string;
  dataTest?: string;
}

export class AiPlannerService {
  private ai: GoogleGenAI;
  private modelName = 'gemini-3.5-flash-lite'; // <-- แก้ไขบรรทัดนี้

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }

  async planTestActions(
    testCase: TestCaseRow,
    currentUrl: string,
    pageElements: PageElementHint[]
  ): Promise<PlaywrightAction[]> {
    const prompt = `
คุณเป็นผู้เชี่ยวชาญด้าน QA Automation ด้วย Playwright
หน้าที่ของคุณคือแปลง Test Case ให้เป็นลำดับคำสั่ง JSON เพื่อให้โปรแกรมรันบนเบราว์เซอร์จริง

ข้อมูลหน้าเว็บปัจจุบัน:
- URL: ${currentUrl}
- Interactive Elements ที่พบ (เลือกใช้ selector ที่เสถียร เช่น [data-test="..."], #id, หรือ text):
${JSON.stringify(pageElements.slice(0, 80), null, 2)}

ข้อมูล Test Case:
- Test ID: ${testCase.testId}
- Module: ${testCase.module}
- Scenario: ${testCase.scenario}
- Pre-condition: ${testCase.preCondition}
- Test Steps: ${testCase.testSteps}
- Test Data: ${testCase.testData}
- Expected Result: ${testCase.expectedResult}

กติกาการตอบ:
1. ตอบกลับเป็น **JSON Array เท่านั้น** ห้ามมีข้อความอธิบายนอก JSON และห้ามใช้ markdown \`\`\`json
2. แต่ละ item ใน array ต้องมีโครงสร้างตามนี้:
   - "type": หนึ่งใน "goto" | "fill" | "click" | "selectOption" | "assertUrl" | "assertText" | "assertNotVisible"
   - "selector": CSS/Playwright selector (ใช้สำหรับ fill, click, selectOption, assertText, assertNotVisible)
   - "value": ข้อความที่จะกรอก (สำหรับ fill) หรือ value/label ของ dropdown (สำหรับ selectOption)
   - "urlContains": ข้อความที่ควรมีใน URL (สำหรับ assertUrl)
   - "textContains": ข้อความที่ควรปรากฏบนหน้าเว็บหรือ element (สำหรับ assertText)
   - "description": คำอธิบายสั้นๆ ว่าขั้นตอนนี้ทำอะไร
3. หาก Test Data ระบุว่า "(ว่าง)" หรือ "-" ให้ข้ามการ fill ช่องนั้นหรือกรอกค่าว่างตามความเหมาะสม
4. ปิดท้ายด้วย assertion (assertUrl หรือ assertText) ให้ตรงกับ Expected Result เสมอ
`;

    const response = await this.ai.models.generateContent({
      model: this.modelName,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    });

    const rawText = (response.text || '[]').trim();
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const actions = JSON.parse(cleaned) as PlaywrightAction[];

    if (!Array.isArray(actions) || actions.length === 0) {
      throw new Error(`AI returned empty action plan for ${testCase.testId}`);
    }

    return actions;
  }

  async analyzeFailure(
    testCase: TestCaseRow,
    errorMessage: string,
    screenshotPath?: string
  ): Promise<string> {
    const contents: Array<string | { inlineData: { data: string; mimeType: string } }> = [
      `
คุณคือ Senior QA Engineer ที่ช่วยวิเคราะห์สาเหตุเมื่อ Automated Test ล้มเหลว
สรุปสาเหตุที่เป็นไปได้มากที่สุดเป็นภาษาไทยแบบสั้นกระชับ (ไม่เกิน 2-3 ประโยค) สำหรับบันทึกลงตารางรายงานผล

- Test ID: ${testCase.testId} (${testCase.scenario})
- Expected Result: ${testCase.expectedResult}
- Error ที่เกิดขึ้น: ${errorMessage}
`,
    ];

    if (screenshotPath && fs.existsSync(screenshotPath)) {
      const base64Image = fs.readFileSync(screenshotPath).toString('base64');
      contents.push({
        inlineData: {
          data: base64Image,
          mimeType: 'image/png',
        },
      });
    }
    try {
      const response = await this.ai.models.generateContent({
        model: this.modelName,
        contents,
        config: {
          temperature: 0.2,
        },
      });
      return (response.text || 'ไม่สามารถวิเคราะห์สาเหตุเพิ่มเติมได้').trim();
    } catch (aiErr) {
      return `ไม่สามารถเรียก AI วิเคราะห์ได้: ${aiErr instanceof Error ? aiErr.message : String(aiErr)}`;
    }
  }
}