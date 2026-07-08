// --- SPIKE CODE, NOT PRODUCTION ---
// Continuation of create_project.js: having confirmed the WPILib "New
// Project Creator" webview renders inside code-server, this script actually
// drives it to completion (Template > Java > Timed Skeleton, base folder
// /root/projects, project name SpikeProject, team 9999, no desktop support)
// and clicks "Generate Project". Screenshots + result.json go to ./out2/.
//
// Key implementation note: the wizard's own form (project type/language/
// template buttons, text inputs, Generate button) lives INSIDE a nested
// webview iframe. But clicking "Select a project type" etc. pops a native
// VS Code QuickPick, which renders in the TOP-LEVEL page (outside any
// iframe) -- same as the command palette. So this script alternates between
// operating inside the webview frame (for buttons/inputs) and on the top
// page (for the resulting quick-pick lists).

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE_URL = process.argv[2] || 'http://127.0.0.1:8080';
const OUT_DIR = path.join(__dirname, 'out2');
fs.mkdirSync(OUT_DIR, { recursive: true });

const result = { steps: [] };
const log = (step, ok, detail) => {
  result.steps.push({ step, ok, detail, at: new Date().toISOString() });
  console.log(`[${ok ? 'OK ' : 'FAIL'}] ${step}${detail ? ' - ' + detail : ''}`);
};

function getWebviewFrame(page) {
  return page.frames().find(f => /extensionId=wpilibsuite/.test(f.url()));
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });

  await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('.monaco-workbench', { timeout: 30000 });

  // Ensure focus is on the editor area (not a leftover terminal/panel from a
  // prior run) and no stray overlay is open, before invoking the palette.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  // Click a blank area of the editor region specifically (avoid the bottom
  // terminal panel, which can steal keyboard focus from a prior run's
  // leftover state), then click the "Welcome" tab itself to be sure.
  await page.click('.tabs-and-actions-container .label-name', { timeout: 3000 }).catch(() => {});
  await page.mouse.click(700, 250);
  await page.waitForTimeout(200);

  // Open the wizard via command palette (same as create_project.js step).
  await page.keyboard.press('F1');
  await page.waitForTimeout(400);
  await page.keyboard.type('WPILib: Create a new project');
  await page.waitForTimeout(700);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2000);

  let webviewFrame = getWebviewFrame(page);
  log('wizard-opened', !!webviewFrame, webviewFrame ? webviewFrame.url().slice(0, 80) : 'no webview frame found');
  if (!webviewFrame) {
    await page.screenshot({ path: path.join(OUT_DIR, '00-no-wizard.png'), fullPage: true });
    fs.writeFileSync(path.join(OUT_DIR, 'result.json'), JSON.stringify(result, null, 2));
    await browser.close();
    process.exit(1);
  }
  await page.screenshot({ path: path.join(OUT_DIR, '01-wizard-open.png'), fullPage: true });

  // Helper: click a button inside the webview iframe by visible text.
  async function clickWebviewButton(text) {
    const frame = getWebviewFrame(page);
    const btn = frame.locator(`button:has-text("${text}")`).first();
    await btn.click({ timeout: 5000 });
  }

  // Helper: after clicking something that opens a top-level VS Code
  // QuickPick, pick the entry matching `text`.
  async function pickFromQuickPick(text, timeout = 5000) {
    await page.waitForSelector('.quick-input-widget', { timeout });
    await page.waitForTimeout(400);
    const item = page.locator('.quick-input-list .monaco-list-row', { hasText: text }).first();
    await item.waitFor({ timeout });
    await item.click();
  }

  try {
    await clickWebviewButton('Select a project type');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT_DIR, '02-project-type-picker.png'), fullPage: true });
    await pickFromQuickPick('Template');
    log('select-project-type-template', true);
  } catch (e) { log('select-project-type-template', false, e.message); }

  await page.waitForTimeout(500);

  try {
    await clickWebviewButton('Select a language');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT_DIR, '03-language-picker.png'), fullPage: true });
    await pickFromQuickPick('Java');
    log('select-language-java', true);
  } catch (e) { log('select-language-java', false, e.message); }

  await page.waitForTimeout(500);

  try {
    await clickWebviewButton('Select a project base');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT_DIR, '04-template-picker.png'), fullPage: true });
    // Prefer "Timed Skeleton" per task instructions; fall back to first
    // available template if the exact name differs by WPILib version.
    try {
      await pickFromQuickPick('Timed Skeleton', 3000);
      log('select-template-timed-skeleton', true);
    } catch (e0) {
      await page.screenshot({ path: path.join(OUT_DIR, '04b-template-picker-fallback.png'), fullPage: true });
      const firstItem = page.locator('.quick-input-list .monaco-list-row').first();
      const txt = await firstItem.innerText().catch(() => '(unknown)');
      await firstItem.click();
      log('select-template-timed-skeleton', 'fallback', `"Timed Skeleton" not found, picked first entry instead: ${txt}`);
    }
  } catch (e) { log('select-project-base', false, e.message); }

  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT_DIR, '05-after-selections.png'), fullPage: true });

  // Fill Base Folder, Project Name, Team Number directly (they are plain
  // <input> elements inside the webview).
  try {
    const frame = getWebviewFrame(page);
    const baseFolderInput = frame.locator('input').nth(0);
    await baseFolderInput.click();
    await baseFolderInput.fill('/root/projects');

    // Project Name input: locate by preceding label text via proximity;
    // fall back to nth(1) input on the form.
    const inputs = frame.locator('input');
    const count = await inputs.count();
    log('webview-input-count', true, `found ${count} <input> elements`);

    // Heuristic: inputs order in DOM should be Base Folder, Project Name, Team Number
    if (count >= 3) {
      await inputs.nth(1).click();
      await inputs.nth(1).fill('SpikeProject');
      await inputs.nth(2).click();
      await inputs.nth(2).fill('9999');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '06-form-filled.png'), fullPage: true });
    log('fill-project-form', true);
  } catch (e) {
    log('fill-project-form', false, e.message);
    await page.screenshot({ path: path.join(OUT_DIR, '06-form-filled-ERROR.png'), fullPage: true });
  }

  try {
    await clickWebviewButton('Generate Project');
    log('click-generate-project', true);
  } catch (e) {
    log('click-generate-project', false, e.message);
  }

  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(OUT_DIR, '07-after-generate.png'), fullPage: true });

  // Give it a bit longer -- project generation can trigger a background
  // gradle/vendordep resolution step before VS Code offers to open the
  // new folder.
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(OUT_DIR, '08-after-generate-settled.png'), fullPage: true });

  const bodyText = await page.textContent('body').catch(() => '');
  fs.writeFileSync(path.join(OUT_DIR, 'final-body-text.txt'), bodyText || '');

  result.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(OUT_DIR, 'result.json'), JSON.stringify(result, null, 2));
  console.log('\n--- SUMMARY ---');
  console.log(JSON.stringify(result, null, 2));

  await browser.close();
})();
