// Shared helpers for AUTOGET Playwright demo video recording (1920x1080, zoom 100%, clean profile)

import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';

export const BASE_URL = process.env.AUTOGET_URL || 'http://localhost:5173';
export const SLOW_MO = 50;
export const RECORDINGS_DIR = path.resolve('recordings');
export const AUTH_STATE_PATH = path.resolve('auth.json');

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function typeSlowly(page: Page, selector: string, text: string, delayMs = 45): Promise<void> {
  const loc = page.locator(selector).first();
  await loc.waitFor({ state: 'visible', timeout: 8000 });
  await loc.click();
  await loc.fill('');
  for (const ch of text) {
    await page.keyboard.type(ch);
    await sleep(delayMs + Math.floor(Math.random() * 20));
  }
}

export async function smoothScrollTo(page: Page, selectorOrRatio: string | number, steps = 28): Promise<void> {
  const startY = await page.evaluate(() => window.scrollY);
  let targetY = 0;

  if (typeof selectorOrRatio === 'number') {
    const maxY = await page.evaluate(() => document.body.scrollHeight - window.innerHeight);
    targetY = Math.max(0, Math.round(maxY * selectorOrRatio));
  } else {
    const el = page.locator(selectorOrRatio).first();
    await el.waitFor({ state: 'attached', timeout: 8000 });
    const box = await el.boundingBox();
    targetY = box ? Math.max(0, Math.round(startY + box.y - 72)) : startY;
  }

  const delta = (targetY - startY) / steps;
  for (let i = 1; i <= steps; i++) {
    await page.evaluate((y: number) => window.scrollTo(0, y), Math.round(startY + delta * i));
    await sleep(28);
  }
}

export async function hideDevOverlays(page: Page): Promise<void> {
  await page.addInitScript(() => {
    // Prevent Vite error overlays or distracting focus rings from ruining demo frames
    const style = document.createElement('style');
    style.textContent = `
      vite-error-overlay, #webpack-dev-server-client-overlay { display: none !important; }
      ::-webkit-scrollbar { width: 6px; height: 6px; }
      ::-webkit-scrollbar-thumb { background: #334155; border-radius: 3px; }
    `;
    document.addEventListener('DOMContentLoaded', () => document.head.appendChild(style));
  });
}

export async function launchCleanScene(
  sceneName: string,
  options: { useAuth?: boolean; fakeCamera?: boolean } = {},
): Promise<{ browser: Browser; context: BrowserContext; page: Page; mark: (label: string) => void }> {
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
  const t0 = Date.now();
  const marks: Array<{ sec: number; label: string }> = [];
  const mark = (label: string) => {
    const sec = Number(((Date.now() - t0) / 1000).toFixed(2));
    marks.push({ sec, label });
    console.log(`[${sceneName} @ ${sec}s] ${label}`);
  };

  const launchArgs = [
    '--window-size=1920,1080',
    '--force-device-scale-factor=1',
    '--disable-infobars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-blink-features=AutomationControlled',
  ];

  if (options.fakeCamera) {
    launchArgs.push('--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream');
  }

  const systemChrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const systemEdge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const launchOptions: Parameters<typeof chromium.launch>[0] = {
    headless: false,
    slowMo: SLOW_MO,
    args: launchArgs,
  };
  // Prefer installed system Chrome/Edge if Playwright revision differs from cached chromium-1234
  if (fs.existsSync(systemChrome)) {
    launchOptions.executablePath = systemChrome;
  } else if (fs.existsSync(systemEdge)) {
    launchOptions.executablePath = systemEdge;
  }

  const browser = await chromium.launch(launchOptions);

  const contextOpts: Parameters<Browser['newContext']>[0] = {
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    recordVideo: { dir: RECORDINGS_DIR, size: { width: 1920, height: 1080 } },
    permissions: options.fakeCamera ? ['camera'] : [],
  };

  if (options.useAuth && fs.existsSync(AUTH_STATE_PATH)) {
    contextOpts.storageState = AUTH_STATE_PATH;
  }

  const context = await browser.newContext(contextOpts);
  const page = await context.newPage();
  await hideDevOverlays(page);

  // Override finalize helper stored on page for clean video rename
  (page as any).__finalizeRecording = async () => {
    const vid = page.video();
    await context.close();
    await browser.close();
    if (vid) {
      const srcPath = await vid.path();
      const destPath = path.join(RECORDINGS_DIR, `${sceneName}.webm`);
      if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      fs.renameSync(srcPath, destPath);
      console.log(`Saved video -> ${destPath}`);
    }
    const tsPath = path.join(RECORDINGS_DIR, `${sceneName}_timestamps.json`);
    fs.writeFileSync(tsPath, JSON.stringify({ scene: sceneName, marks }, null, 2));
  };

  return { browser, context, page, mark };
}

export async function clickSidebar(page: Page, label: string): Promise<void> {
  const btn = page.locator(`aside nav button:has(span:text-is("${label}"))`).first();
  await btn.waitFor({ state: 'visible', timeout: 8000 });
  await btn.click();
}

export async function ensureLoggedIn(page: Page, email = 'owner@autoget.ai', pass = 'Autoget2026!'): Promise<void> {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await sleep(900);

  // If bounced to landing page, click Sign in first
  const signInBtn = page.locator('header button:has-text("Sign in")').first();
  if (await signInBtn.isVisible().catch(() => false)) {
    await signInBtn.click();
    await sleep(500);
  }

  // If on LoginPage (either via Sign in or invalid stored token), authenticate & persist fresh state
  const emailInput = page.locator('input[type="email"]').first();
  if (await emailInput.isVisible().catch(() => false)) {
    await typeSlowly(page, 'input[type="email"]', email, 18);
    await typeSlowly(page, 'input[type="password"]', pass, 18);
    await page.keyboard.press('Enter');
    await page.locator('aside nav').first().waitFor({ state: 'visible', timeout: 10000 });
    await page.context().storageState({ path: AUTH_STATE_PATH });
    await sleep(600);
  }
}

export async function finalizeScene(page: Page): Promise<void> {
  await (page as any).__finalizeRecording();
}
