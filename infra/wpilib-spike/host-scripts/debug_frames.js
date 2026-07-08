// Debug helper: open the wizard, wait, then enumerate ALL frames (including
// ones that might attach after the initial webview host frame loads) and
// try to read each one's body text / button count, to find where the
// wizard's actual DOM content lives so drive_wizard.js can target it.
const { chromium } = require('playwright');
const BASE_URL = process.argv[2] || 'http://127.0.0.1:8080';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('.monaco-workbench', { timeout: 30000 });
  await page.keyboard.press('Escape');
  await page.mouse.click(700, 250);
  await page.waitForTimeout(200);
  await page.keyboard.press('F1');
  await page.waitForTimeout(400);
  await page.keyboard.type('WPILib: Create a new project');
  await page.waitForTimeout(700);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(4000);

  const frames = page.frames();
  console.log(`Total frames: ${frames.length}`);
  for (const f of frames) {
    console.log('----');
    console.log('url:', f.url());
    try {
      const btnCount = await f.locator('button').count();
      console.log('button count:', btnCount);
      if (btnCount > 0) {
        const texts = await f.locator('button').allInnerTexts();
        console.log('button texts:', JSON.stringify(texts));
      }
    } catch (e) {
      console.log('error querying frame:', e.message);
    }
  }
  await browser.close();
})();
