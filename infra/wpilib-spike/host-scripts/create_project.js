// --- SPIKE CODE, NOT PRODUCTION ---
// Purpose: drive code-server's web UI (running in the wpilib-spike container,
// mapped to localhost:8080) with a headless Playwright browser to exercise the
// single riskiest step in docs/drafts/wpilib-embed.md #6.1: using the WPILib
// VS Code extension's "Create a new project" command -- which opens a
// multi-step VS Code *webview* wizard -- from INSIDE code-server, not desktop
// VS Code. This is what a real student's browser would do; a human isn't
// available in this environment to click through it, so Playwright stands in
// for the browser + mouse/keyboard.
//
// Usage: node create_project.js <code-server-base-url>
// Writes screenshots + a JSON result summary to ./out/
//
// Exit behavior: does NOT throw on wizard failure -- it records what
// happened at each step so a partial failure is still diagnosable.

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE_URL = process.argv[2] || 'http://localhost:8080';
const OUT_DIR = path.join(__dirname, 'out');
fs.mkdirSync(OUT_DIR, { recursive: true });

function shot(page, name) {
  return page.screenshot({ path: path.join(OUT_DIR, name), fullPage: true });
}

(async () => {
  const result = { steps: [], baseUrl: BASE_URL, startedAt: new Date().toISOString() };
  const log = (step, ok, detail) => {
    result.steps.push({ step, ok, detail, at: new Date().toISOString() });
    console.log(`[${ok ? 'OK ' : 'FAIL'}] ${step}${detail ? ' - ' + detail : ''}`);
  };

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });

  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 60000 });
    await shot(page, '01-loaded.png');
    log('load-ui', true, `title=${await page.title()}`);
  } catch (e) {
    log('load-ui', false, e.message);
    await browser.close();
    fs.writeFileSync(path.join(OUT_DIR, 'result.json'), JSON.stringify(result, null, 2));
    process.exit(1);
  }

  // Wait for the VS Code workbench to actually be interactive (monaco/workbench
  // DOM present), not just the HTML shell.
  try {
    await page.waitForSelector('.monaco-workbench', { timeout: 30000 });
    log('workbench-ready', true);
  } catch (e) {
    log('workbench-ready', false, e.message);
  }

  // --- Check the WPILib extension is listed & active via the Extensions view ---
  try {
    // Open command palette with F1, run "Extensions: Show Installed Extensions"
    await page.keyboard.press('F1');
    await page.waitForTimeout(500);
    await page.keyboard.type('Extensions: Show Installed Extensions');
    await page.waitForTimeout(500);
    await shot(page, '02-command-palette-extensions.png');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2000);
    await shot(page, '03-extensions-view.png');
    const bodyText = await page.textContent('body');
    const hasWpilib = /wpilib/i.test(bodyText);
    log('extensions-view-shows-wpilib', hasWpilib, hasWpilib ? 'found "wpilib" text in Extensions view' : 'no match for "wpilib" in page text');
  } catch (e) {
    log('extensions-view-shows-wpilib', false, e.message);
  }

  // --- The actual risky step: WPILib "Create a new project" via command palette ---
  try {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.keyboard.press('F1');
    await page.waitForTimeout(500);
    await page.keyboard.type('WPILib: Create a new project');
    await page.waitForTimeout(800);
    await shot(page, '04-command-palette-create-project.png');

    // Look at the quick-pick list; only proceed if we can see a matching entry.
    const paletteText = await page.textContent('.quick-input-widget').catch(() => '');
    const hasCommand = /create a new project/i.test(paletteText || '');
    log('command-palette-shows-wpilib-create', hasCommand, paletteText ? paletteText.slice(0, 200) : 'quick-input-widget not found');

    if (hasCommand) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(2500);
      await shot(page, '05-after-invoke.png');

      // WPILib's wizard is a webview (an <iframe> hosting its own webview content).
      const frames = page.frames();
      const frameInfo = frames.map(f => f.url());
      fs.writeFileSync(path.join(OUT_DIR, 'frames-after-invoke.json'), JSON.stringify(frameInfo, null, 2));
      const webviewFrame = frames.find(f => /webview/i.test(f.url()));
      log('webview-frame-present', !!webviewFrame, webviewFrame ? webviewFrame.url() : `frames seen: ${frameInfo.join(', ')}`);

      if (webviewFrame) {
        // Try to read the visible text inside the webview to see what wizard
        // step rendered ("New Project", template picker, base folder picker, etc).
        try {
          const wvText = await webviewFrame.evaluate(() => document.body ? document.body.innerText : '(no body)');
          fs.writeFileSync(path.join(OUT_DIR, 'webview-text.txt'), wvText || '(empty)');
          log('webview-renders-content', !!(wvText && wvText.trim().length > 0), (wvText || '').slice(0, 300));
        } catch (e2) {
          log('webview-renders-content', false, e2.message);
        }
      }
    }
  } catch (e) {
    log('wpilib-create-project-flow', false, e.message);
  }

  await shot(page, '06-final-state.png');
  result.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(OUT_DIR, 'result.json'), JSON.stringify(result, null, 2));
  console.log('\n--- SUMMARY ---');
  console.log(JSON.stringify(result, null, 2));

  await browser.close();
})();
