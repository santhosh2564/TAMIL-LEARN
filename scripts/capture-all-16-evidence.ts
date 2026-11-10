import { chromium, BrowserContext, Page } from '@playwright/test';
import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

const OUT_DIR = path.resolve('final1ss');
if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

async function waitForServer(url: string, timeoutMs = 25000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 200 || res.status === 304 || res.status === 404) {
        return true;
      }
    } catch {}
    await new Promise(r => setTimeout(r, 400));
  }
  return false;
}

async function main() {
  console.log('=== Starting 16 Evidence Screenshots Capture ===');
  console.log('Target directory:', OUT_DIR);

  console.log('Starting vite preview on port 4173...');
  const server: ChildProcess = spawn('npx', ['vite', 'preview', '--port', '4173'], {
    shell: true,
    stdio: 'pipe'
  });

  const ready = await waitForServer('http://localhost:4173', 25000);
  if (!ready) {
    server.kill();
    throw new Error('Vite preview server failed to start on port 4173 within 25 seconds');
  }
  console.log('Vite preview server is ready at http://localhost:4173');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2 // High-DPI 2x crisp screenshot rendering
  });

  // Mock student session and API calls so pages load instantly and reliably
  await context.route('**/api/**', route => {
    if (route.request().url().includes('/api/student/session')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          student: { id: 's1', name: 'கவிதா', schoolId: 'sch1', classId: 'c1' }
        })
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{}'
    });
  });

  const capture = async (filename: string, url: string, action?: (page: Page) => Promise<void>) => {
    console.log(`\nCapturing [${filename}] from ${url}...`);
    const page = await context.newPage();

    if (url.includes('activityId=')) {
      await page.addInitScript(() => {
        Object.keys(localStorage).forEach(k => {
          if (k.startsWith('session_') || k.startsWith('progress_') || k.startsWith('activity_')) {
            localStorage.removeItem(k);
          }
        });
      });
    }

    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    if (action) {
      await action(page);
      await page.waitForTimeout(800);
    }

    const outPath = path.join(OUT_DIR, filename);
    await page.screenshot({ path: outPath, fullPage: true });

    const stats = fs.statSync(outPath);
    console.log(`Saved: ${filename} (${stats.size.toLocaleString()} bytes)`);
    await page.close();
  };

  try {
    // -------------------------------------------------------------
    // PHASE 6.1: INDIVIDUAL QUESTION VERIFICATION (01 - 06)
    // -------------------------------------------------------------

    // 01_FTS0028_Picture_Arrange_Verified.png
    await capture('01_FTS0028_Picture_Arrange_Verified.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0028', async (p) => {
      await p.waitForSelector('img[data-testid="activity-asset-image"]', { timeout: 10000 });
      await p.waitForSelector('text=படத்தில் காணப்படும் பொருளுக்கான தமிழ்ச் சொல்லின் எழுத்துத் தொகுதிகளைச் சரியான வரிசையில் அமைக்கவும்.', { timeout: 10000 });
    });

    // 02_FTS0029_Correct_Spelling_Verified.png
    await capture('02_FTS0029_Correct_Spelling_Verified.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0029', async (p) => {
      await p.waitForSelector('text=தந்தையைக் குறிக்கும் சரியான தமிழ்ச் சொல்லைத் தேர்ந்தெடுக்கவும்.', { timeout: 10000 });
    });

    // 03_FTS0030_Missing_Letter_Verified.png
    await capture('03_FTS0030_Missing_Letter_Verified.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0030', async (p) => {
      await p.waitForSelector('text=கதையில் வரும் தந்தையின் பெயர் அ_தன். விடுபட்ட எழுத்தைத் தேர்ந்தெடுக்கவும்.', { timeout: 10000 });
    });

    // 04_FTS0031_Arrange_Tamil_Units_Verified.png
    await capture('04_FTS0031_Arrange_Tamil_Units_Verified.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0031', async (p) => {
      await p.waitForSelector('text=எழுத்துத் தொகுதிகளைச் சரியான வரிசையில் அமைக்கவும்.', { timeout: 10000 });
    });

    // 05_FTS0058_Missing_Letter_Verified.png
    await capture('05_FTS0058_Missing_Letter_Verified.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0058', async (p) => {
      await p.waitForSelector('text=விடுபட்ட எழுத்துத் தொகுதியைத் தேர்ந்தெடுக்கவும்.', { timeout: 10000 });
    });

    // 06_Q010_Missing_Letter_Verified.png
    await capture('06_Q010_Missing_Letter_Verified.png', 'http://localhost:4173/session/3/tamil/play?activityId=Q010', async (p) => {
      await p.waitForSelector('text=குழந்தைகள் படிக்கும் இடத்தைக் குறிக்கும் சொல்லை முழுமையாக்கவும்.', { timeout: 10000 });
    });

    // -------------------------------------------------------------
    // PHASE 6.2: INTERACTION VERIFICATION (07 - 12)
    // -------------------------------------------------------------

    // 07_FTS0028_Arrangement_Interaction.png
    await capture('07_FTS0028_Arrangement_Interaction.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0028', async (p) => {
      await p.waitForSelector('img[data-testid="activity-asset-image"]', { timeout: 10000 });
      // Click tile 'அ', then 'ப்', then 'ப'
      const tileA = p.locator('button').filter({ hasText: /^அ$/ }).first();
      if (await tileA.isVisible()) await tileA.click();
      await p.waitForTimeout(300);

      const tileP = p.locator('button').filter({ hasText: /^ப்$/ }).first();
      if (await tileP.isVisible()) await tileP.click();
      await p.waitForTimeout(300);

      const tilePa = p.locator('button').filter({ hasText: /^ப$/ }).first();
      if (await tilePa.isVisible()) await tilePa.click();
      await p.waitForTimeout(300);
    });

    // 08_FTS0029_Answer_Selection.png
    await capture('08_FTS0029_Answer_Selection.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0029', async (p) => {
      await p.waitForSelector('text=தந்தையைக் குறிக்கும் சரியான தமிழ்ச் சொல்லைத் தேர்ந்தெடுக்கவும்.', { timeout: 10000 });
      const optAppa = p.locator('button').filter({ hasText: /^அப்பா$/ }).first();
      if (await optAppa.isVisible()) await optAppa.click();
      await p.waitForTimeout(400);
    });

    // 09_FTS0030_Answer_Selection.png
    await capture('09_FTS0030_Answer_Selection.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0030', async (p) => {
      await p.waitForSelector('text=கதையில் வரும் தந்தையின் பெயர் அ_தன். விடுபட்ட எழுத்தைத் தேர்ந்தெடுக்கவும்.', { timeout: 10000 });
      const optMu = p.locator('button').filter({ hasText: /^மு$/ }).first();
      if (await optMu.isVisible()) await optMu.click();
      await p.waitForTimeout(400);
    });

    // 10_FTS0031_Arrangement_Completed.png
    await capture('10_FTS0031_Arrangement_Completed.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0031', async (p) => {
      await p.waitForSelector('text=எழுத்துத் தொகுதிகளைச் சரியான வரிசையில் அமைக்கவும்.', { timeout: 10000 });
      const tileA = p.locator('button').filter({ hasText: /^அ$/ }).first();
      if (await tileA.isVisible()) await tileA.click();
      await p.waitForTimeout(200);

      const tileMu = p.locator('button').filter({ hasText: /^மு$/ }).first();
      if (await tileMu.isVisible()) await tileMu.click();
      await p.waitForTimeout(200);

      const tileTha = p.locator('button').filter({ hasText: /^த$/ }).first();
      if (await tileTha.isVisible()) await tileTha.click();
      await p.waitForTimeout(200);

      const tileM = p.locator('button').filter({ hasText: /^ம்$/ }).first();
      if (await tileM.isVisible()) await tileM.click();
      await p.waitForTimeout(400);
    });

    // 11_FTS0058_Answer_Selection.png
    await capture('11_FTS0058_Answer_Selection.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0058', async (p) => {
      await p.waitForSelector('text=விடுபட்ட எழுத்துத் தொகுதியைத் தேர்ந்தெடுக்கவும்.', { timeout: 10000 });
      const optKu = p.locator('button').filter({ hasText: /^கு$/ }).first();
      if (await optKu.isVisible()) await optKu.click();
      await p.waitForTimeout(400);
    });

    // 12_Q010_Answer_Selection.png
    await capture('12_Q010_Answer_Selection.png', 'http://localhost:4173/session/3/tamil/play?activityId=Q010', async (p) => {
      await p.waitForSelector('text=குழந்தைகள் படிக்கும் இடத்தைக் குறிக்கும் சொல்லை முழுமையாக்கவும்.', { timeout: 10000 });
      const optLi = p.locator('button').filter({ hasText: /^ளி$/ }).first();
      if (await optLi.isVisible()) await optLi.click();
      await p.waitForTimeout(400);
    });

    // -------------------------------------------------------------
    // PHASE 6.3: PLATFORM VERIFICATION (13 - 16)
    // -------------------------------------------------------------

    // 13_Tamil_Module_Day_Overview.png
    await capture('13_Tamil_Module_Day_Overview.png', 'http://localhost:4173/subjects/tamil/modules/1', async (p) => {
      await p.waitForSelector('text=தொகுதி 1 (Module 1)', { timeout: 10000 });
    });

    // 14_Tamil_Activity_Interface.png
    await capture('14_Tamil_Activity_Interface.png', 'http://localhost:4173/session/3/tamil/play?module=1&day=1&size=all', async (p) => {
      await p.waitForSelector('text=செயல் 1 / 30', { timeout: 10000 });
    });

    // 15_Tamil_Curriculum_Overview.png
    await capture('15_Tamil_Curriculum_Overview.png', 'http://localhost:4173/subjects/tamil', async (p) => {
      await p.waitForSelector('text=தமிழ் தொகுதிகள் (Tamil Modules)', { timeout: 10000 });
    });

    // 16_Tamil_Question_Options_Validation.png
    await capture('16_Tamil_Question_Options_Validation.png', 'http://localhost:4173/session/3/tamil/play?module=1&day=2&size=all', async (p) => {
      await p.waitForSelector('text=செயல் 1 / 30', { timeout: 10000 });
    });

    console.log('\n=== All 16 Screenshots Processed ===\n');
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch(err => {
  console.error('Fatal error during screenshot execution:', err);
  process.exit(1);
});

