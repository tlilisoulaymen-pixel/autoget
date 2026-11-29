// Scene 3: Login + 5-Step Onboarding Wizard + Tunisian CIN KYC + Link Business Trigger (0:40–1:15)
// Run `python demo-video/seed_demo_data.py --mode onboarding` before recording this scene!

import { AUTH_STATE_PATH, BASE_URL, finalizeScene, launchCleanScene, sleep, typeSlowly } from './_helpers';

(async () => {
  const { page, context, mark } = await launchCleanScene('scene3_onboarding', { fakeCamera: true });

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await sleep(600);

  // Open Login from Landing CTA
  await page.locator('button:has-text("Sign in")').first().click();
  await sleep(700);
  mark('Login screen visible');

  // 0:41 — Sign in as Owner
  await typeSlowly(page, 'input[type="email"]', 'owner@autoget.ai', 35);
  await typeSlowly(page, 'input[type="password"]', 'Autoget2026!', 35);
  await sleep(350);
  await page.keyboard.press('Enter');
  await sleep(1500);
  mark('Onboarding Wizard Step 1/5 opened');

  // 0:44 — Step 1: Identity
  await typeSlowly(page, 'input[placeholder*="Alex"]', 'Karim Benali', 45);
  await typeSlowly(page, 'input[placeholder*="Founder"]', 'Managing Director', 45);
  await sleep(600);
  await page.locator('button:has-text("Next")').click();
  await sleep(900);
  mark('Onboarding Step 2/5: Tunisian CIN Biometric KYC');

  // 0:46 — Step 2: Show live webcam & yaw liveness gauge for ~4s, then proceed smoothly
  // Fake device stream runs continuously in Chrome; if manually recording, operator turns face left/right.
  await sleep(4500);
  mark('KYC live biometric frame pause complete');
  const skipKyc = page.locator('button:has-text("Verify later")');
  if (await skipKyc.isVisible()) {
    await skipKyc.click();
  } else {
    await page.locator('button:has-text("Next")').click();
  }
  await sleep(700);
  mark('Onboarding Step 3/5: Business Setup');

  // 0:57 — Step 3: Business Setup
  await typeSlowly(page, 'input[placeholder*="Lumina"]', 'Apex Precision Systems', 40);
  await sleep(300);
  await page.locator('button:has-text("Manufacturing")').click();
  await sleep(700);
  await page.locator('button:has-text("Next")').click();
  await sleep(700);
  mark('Onboarding Step 4/5: Team & Revenue Target');

  // 1:01 — Step 4: Scale & Revenue slider -> $250,000
  await page.locator('button:has-text("11-50")').click();
  await sleep(400);
  await page.locator('input[type="range"]').evaluate((el: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    setter?.call(el, '250000');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(1400);
  mark('WOW: Revenue slider set to $250,000');
  await page.locator('button:has-text("Next")').click();
  await sleep(700);
  mark('Onboarding Step 5/5: Channels & Goals');

  // 1:07 — Step 5: Channels & Goals -> Link a Business
  for (const ch of ['Stripe Payments', 'Shopify Store', 'Odoo ERP', 'API / Webhooks']) {
    await page.locator(`button:has-text("${ch}")`).click();
    await sleep(180);
  }
  for (const goal of ['Automate order processing', 'VAT / tax compliance', 'Inventory management']) {
    await page.locator(`button:has-text("${goal}")`).click();
    await sleep(200);
  }
  await sleep(400);

  // Click "Link a Business" so the LinkBusinessPanel drawer opens cleanly
  await page.locator('button:has-text("Link a Business")').click();
  await sleep(1500);
  mark('Link Business Drawer opened');

  // Trigger a live order through the 8-agent pipeline
  const liveTriggerBtn = page.locator('button:has-text("Run Live Trigger")').first();
  if (await liveTriggerBtn.isVisible()) {
    await liveTriggerBtn.click();
    mark('WOW: Clicked Run Live Trigger — routing ORD through 8 agents');
    await sleep(2200);
  }

  // Save authenticated session state for Scenes 4, 5, 6
  await context.storageState({ path: AUTH_STATE_PATH });
  await finalizeScene(page);
})();
