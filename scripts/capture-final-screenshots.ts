import { chromium, BrowserContext } from '@playwright/test';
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

async function loginStudent(context: BrowserContext) {
  const page = await context.newPage();
  await page.goto('http://localhost:4173/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input', { timeout: 10000 });
  await page.fill('input', 'கவிதா');
  await page.click('button[type="submit"]');
  await page.waitForTimeout(1500);
  await page.close();
}

async function main() {
  console.log('Starting vite preview on port 4173...');
  const server: ChildProcess = spawn('npx', ['vite', 'preview', '--port', '4173'], {
    shell: true,
    stdio: 'pipe'
  });

  const ready = await waitForServer('http://localhost:4173', 25000);
  if (!ready) {
    server.kill();
    throw new Error('Vite preview server failed to start within 25 seconds');
  }
  console.log('Vite preview server ready at http://localhost:4173');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 2 // High-DPI crisp screenshot rendering
  });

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

  try {

    // Helper to capture a page
    const capture = async (name: string, url: string, action?: (p: any) => Promise<void>) => {
      console.log(`Capturing: ${name}...`);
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
      console.log('Page URL:', page.url(), 'Body text snippet:', (await page.locator('body').innerText()).slice(0, 200).replace(/\n/g, ' '));
      if (action) {
        await action(page);
      }
      const outPath = path.join(OUT_DIR, name);
      await page.screenshot({ path: outPath, fullPage: true });
      console.log(`Saved: ${outPath}`);
      await page.close();
    };

    // 1. FTS0031 - Initial Arrange Tamil Units view
    await capture('01_FTS0031_arrange_tamil_units_fixed.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0031', async (p) => {
      await p.waitForSelector('text=எழுத்துத் தொகுதிகளைச் சரியான வரிசையில் அமைக்கவும்.', { timeout: 10000 });
    });

    // 2. FTS0031 - Solved token arrangement (அ-மு-த-ம்)
    await capture('02_FTS0031_arranged_tokens_solved.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0031', async (p) => {
      await p.waitForSelector('text=எழுத்துத் தொகுதிகளைச் சரியான வரிசையில் அமைக்கவும்.', { timeout: 10000 });
      const btnA = p.locator('button').filter({ hasText: /^அ$/ }).first();
      if (await btnA.isVisible()) await btnA.click();
      await p.waitForTimeout(200);

      const btnMu = p.locator('button').filter({ hasText: /^மு$/ }).first();
      if (await btnMu.isVisible()) await btnMu.click();
      await p.waitForTimeout(200);

      const btnTha = p.locator('button').filter({ hasText: /^த$/ }).first();
      if (await btnTha.isVisible()) await btnTha.click();
      await p.waitForTimeout(200);

      const btnM = p.locator('button').filter({ hasText: /^ம்$/ }).first();
      if (await btnM.isVisible()) await btnM.click();
      await p.waitForTimeout(500);
    });

    // 3. FTS0028 - Picture -> Arrange with image of அப்பளம் and letter tiles
    await capture('03_FTS0028_picture_arrange_fixed.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0028', async (p) => {
      await p.waitForSelector('img[data-testid="activity-asset-image"]', { timeout: 10000 });
    });

    // 4. FTS0430 - Module 4 Arrange Tamil Units for சுற்றி (Fixed from spelling-choice)
    await capture('04_FTS0430_arrange_tamil_units_fixed.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0430', async (p) => {
      await p.waitForSelector('text=கீழே உள்ள எழுத்து அலகுகளைச் சரியான வரிசையில் அமைத்து சொல்லை உருவாக்கு.', { timeout: 10000 });
    });

    // 5. FTS0523 - Module 4 Day 5 Arrange Tamil Units for திரும்பு (Fixed from spelling-choice)
    await capture('05_FTS0523_arrange_tamil_units_fixed.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0523', async (p) => {
      await p.waitForSelector('text=கொடுக்கப்பட்டுள்ள தமிழ் அலகுகளைச் சரியான வரிசையில் அமைத்து சொல்லை உருவாக்கு.', { timeout: 10000 });
    });

    // 6. Module 1 Day 2 Session Overview Flow
    await capture('06_module1_day2_session_overview.png', 'http://localhost:4173/session/3/tamil/play?module=1&day=2&size=all');

    // 7. Tamil Module 1 Detail Page (Showing 5 Days curriculum breakdown)
    await capture('07_tamil_module1_5days_schedule.png', 'http://localhost:4173/subjects/tamil/modules/1');

    // 8. Tamil Curriculum Overview (All 8 Modules)
    await capture('08_tamil_curriculum_8_modules_overview.png', 'http://localhost:4173/subjects/tamil');

    // 9. FTS0058 - Missing Letter for அழகு (Day 1, Question 7) - Fixed from having leaked template as 5th option
    await capture('09_FTS0058_missing_letter_fixed.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0058', async (p) => {
      await p.waitForSelector('text=விடுபட்ட எழுத்துத் தொகுதியைத் தேர்ந்தெடுக்கவும்.', { timeout: 10000 });
    });

    // 10. Q010 - Missing Letter for பள்ளி (Day 1, Question 15) - Fixed from having leaked template as 5th option
    await capture('10_Q010_missing_letter_fixed.png', 'http://localhost:4173/session/3/tamil/play?activityId=Q010', async (p) => {
      await p.waitForSelector('text=குழந்தைகள் படிக்கும் இடத்தைக் குறிக்கும் சொல்லை முழுமையாக்கவும்.', { timeout: 10000 });
    });

    // 11. FTS0029 - Correct Spelling for அப்பா (Day 1, Question 16)
    await capture('11_FTS0029_correct_spelling_fixed.png', 'http://localhost:4173/session/3/tamil/play?activityId=FTS0029', async (p) => {
      await p.waitForSelector('text=தந்தையைக் குறிக்கும் சரியான தமிழ்ச் சொல்லைத் தேர்ந்தெடுக்கவும்.', { timeout: 10000 });
    });

    console.log('\n=============================================');
    console.log('SUCCESS: All 11 screenshots captured into final1ss!');
    console.log('=============================================\n');
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch(err => {
  console.error('Screenshot capture failed:', err);
  process.exit(1);
});
