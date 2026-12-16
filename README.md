# SauceDemo AI Test Runner & Auto-Reporter

โปรเจกต์ `saucedemo-ai-tester` เป็นระบบทดสอบเว็บอัตโนมัติที่ผสาน **Playwright**, **Gemini API** และ **Google Sheets API** เพื่ออ่าน Test Case จากตาราง รันทดสอบบนเบราว์เซอร์จริง และรายงานผลกลับไปยัง Google Sheets

## ความสามารถหลัก

- **อ่าน Test Case แบบคัดกรอง:** เชื่อมต่อกับแท็บ `TestCases` (ค่าเริ่มต้น) ผ่าน Google Service Account แล้วเลือกเฉพาะแถวที่ `Run Flag` เป็น `YES` พร้อมเก็บหมายเลขแถวเดิมเพื่ออัปเดตผล
- **แปลง Test Case เป็น Playwright actions:** ส่งรายละเอียด Test Case และ Interactive Elements ที่พบในหน้าเว็บให้ Gemini สร้างลำดับคำสั่ง JSON รองรับ `goto`, `fill`, `click`, `selectOption`, `assertUrl`, `assertText` และ `assertNotVisible`
- **รันทดสอบบนเบราว์เซอร์จริงให้เห็น:** ใช้ Playwright เปิด Chromium และทำงานตาม action ที่ AI สร้าง โดยรองรับการเตรียมสถานะล็อกอินสำหรับเคสที่ต้องเข้าสู่ระบบ
- **บันทึกหลักฐานและวิเคราะห์เมื่อไม่ผ่าน:** เมื่อเกิดข้อผิดพลาด Runner จะพยายามบันทึก screenshot ลง `screenshots/` และส่งข้อความ error พร้อมภาพให้ Gemini ช่วยสรุปสาเหตุเบื้องต้น
- **อัปเดตผลกลับ Google Sheets:** เขียน `Status` (`PASS`/`FAIL`), `Actual Result`, `AI Root Cause`, `Evidence Link` และเวลาเรียกใช้ล่าสุดกลับลงแถวเดิม หากแท็บ `Summary` ในชีตตั้งสูตรอ้างอิงผลเหล่านี้ไว้ สูตรจะคำนวณยอดและ Pass Rate ตามข้อมูลที่อัปเดต

> AI สร้างแผนทดสอบจากข้อมูลที่ได้รับ ผลการรันทดสอบจริงจาก Playwright เป็นตัวกำหนดสถานะผ่านหรือไม่ผ่าน

## สิ่งที่ต้องมี

- Node.js และ npm
- บัญชี Google Cloud ที่เปิดใช้ Google Sheets API และ Service Account
- Google Sheet ที่แชร์ให้ Service Account ด้วยสิทธิ์แก้ไข
- Gemini API key
- Chromium สำหรับ Playwright

## ติดตั้ง

```bash
npm install
npx playwright install chromium
```

## ตั้งค่า

### 1. ตั้งค่า environment variables

กรอกค่าต่อไปนี้ในไฟล์ `.env` ที่ root ของโปรเจกต์:

```dotenv
GEMINI_API_KEY=ใส่_Gemini_API_Key
SHEET_ID=ใส่_Google_Spreadsheet_ID
SHEET_TAB_NAME=TestCases
GOOGLE_APPLICATION_CREDENTIALS=./credentials/service-account.json
TARGET_URL=https://www.saucedemo.com
HEADLESS=true
```

`GEMINI_API_KEY` และ `SHEET_ID` จำเป็น ส่วน `SHEET_TAB_NAME`, `GOOGLE_APPLICATION_CREDENTIALS` และ `TARGET_URL` มีค่าเริ่มต้นตามตัวอย่างข้างต้น `HEADLESS` จะเป็นโหมด headless เฉพาะเมื่อกำหนดเป็น `true`; หากไม่กำหนดหรือกำหนดเป็นค่าอื่น จะเปิดหน้าต่างเบราว์เซอร์

### 2. ตั้งค่า Google Service Account

1. เปิดใช้ Google Sheets API ใน Google Cloud project ของคุณ
2. สร้าง Service Account และดาวน์โหลดไฟล์ JSON credentials
3. วางไฟล์ไว้ที่ `credentials/service-account.json` หรือกำหนด path อื่นผ่าน `GOOGLE_APPLICATION_CREDENTIALS`
4. แชร์ Google Sheet ให้กับอีเมลของ Service Account โดยให้สิทธิ์ Editor

ห้าม commit หรือแชร์ไฟล์ credentials และ `.env` โดยโปรเจกต์ตั้งค่า `.gitignore` ให้ละเว้นไฟล์เหล่านี้แล้ว

### 3. เตรียม Google Sheet

ใส่ header ไว้ในแถวที่ 1 และข้อมูล Test Case ตั้งแต่แถวที่ 2 โดยคอลัมน์ที่โปรแกรมอ่านมีดังนี้:

| คอลัมน์ | ข้อมูล |
| --- | --- |
| A | Test ID |
| B | Module |
| C | Scenario |
| D | Pre-condition |
| E | Test Steps |
| F | Test Data |
| G | Expected Result |
| H | Run Flag |
| I | Status (ผลลัพธ์) |
| J | Actual Result |
| K | AI Root Cause Analysis |
| L | Evidence Link |
| M | Last Executed (Timestamp) |

ตั้งค่า Run Flag ในคอลัมน์ H เป็น `YES` เพื่อให้โปรแกรมรันทดสอบ โปรแกรมอ่านช่วงแถว 2–100 และอัปเดตผลลัพธ์ในคอลัมน์ I–M เฉพาะรายการที่เลือกมารัน เวลาในคอลัมน์ M บันทึกตามเขตเวลา `Asia/Bangkok` ทั้งนี้โปรแกรมไม่ได้สร้างหรืออัปเดตสูตรในแท็บ `Summary` โดยตรง

## วิธีใช้งาน

```bash
npm run test:ai
```

โปรแกรมจะอ่าน Test Case ที่มี Run Flag เป็น `YES` แล้วรันทีละรายการ หากไม่มีรายการที่ต้องรัน โปรแกรมจะจบการทำงานโดยไม่เปิดเบราว์เซอร์

ถ้าการทดสอบล้มเหลว ภาพหน้าจอจะถูกบันทึกใน `screenshots/` โดยใช้ชื่อไฟล์รูปแบบ `<test-id>_<timestamp>.png` ค่า Evidence Link ในชีตเป็น path ของไฟล์ในเครื่องที่รัน ไม่ใช่ URL สาธารณะ

ตรวจสอบ TypeScript ได้ด้วย:

```bash
npx tsc --noEmit
```

## โครงสร้างการทำงาน

| ส่วนประกอบ | หน้าที่หลัก |
| --- | --- |
| [`src/config/env.ts`](src/config/env.ts) | โหลดและตรวจสอบค่าจาก `.env` เช่น URL เป้าหมาย, Sheet ID, credentials, Gemini API key และโหมด headless |
| [`src/services/sheetsService.ts`](src/services/sheetsService.ts) | อ่าน Test Case ที่มี Run Flag เป็น `YES` และอัปเดตผลใน Google Sheets |
| [`src/services/aiPlannerService.ts`](src/services/aiPlannerService.ts) | สร้าง Playwright actions จาก Test Case และ element บนหน้าเว็บ รวมถึงวิเคราะห์สาเหตุเมื่อทดสอบไม่ผ่าน |
| [`src/runner/testRunner.ts`](src/runner/testRunner.ts) | ควบคุม Playwright เปิดหน้าเว็บ ดึง element รัน actions ถ่าย screenshot เมื่อเกิดข้อผิดพลาด และคืนผลการทดสอบ |
| [`src/index.ts`](src/index.ts) | ควบคุมการทำงานตั้งแต่ดึง Test Case รันทีละรายการ อัปเดตผล และปิด browser |
| `screenshots/` | เก็บภาพหน้าจอเมื่อการทดสอบล้มเหลว |
| `credentials/` | เก็บไฟล์ Google Service Account JSON ในเครื่อง |

## ข้อควรทราบ

- Gemini ใช้โมเดล `gemini-3.5-flash-lite` ตามที่กำหนดไว้ใน `AiPlannerService`
- การสร้างแผนทดสอบและวิเคราะห์ข้อผิดพลาดต้องเชื่อมต่อ Gemini API
- กรณี Pre-condition มีคำว่า `Login` และไม่ได้ระบุการเปิดหน้า SauceDemo โดยตรง Runner จะล็อกอินด้วยบัญชีตัวอย่าง `standard_user` / `secret_sauce` ก่อนวางแผนทดสอบบนหน้า inventory
- Screenshot และ Evidence Link ถูกเก็บในเครื่องที่รันโปรแกรม หากต้องการให้ทีมเข้าถึงร่วมกัน ควรนำไฟล์ไปจัดเก็บในระบบแชร์ไฟล์ที่เหมาะสม
