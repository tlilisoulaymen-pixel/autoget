// Scene 2: Landing Page Tour + CTA Click (0:12–0:40)

import { BASE_URL, finalizeScene, launchCleanScene, sleep, smoothScrollTo } from './_helpers';

(async () => {
  const { page, mark } = await launchCleanScene('scene2_landing');

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  mark('Hero loaded — 3D Spline robot right column');
  await sleep(2500);

  // Hover CTA to wake warm gold spotlight
  const heroCta = page.locator('button:has-text("[Enter the command center]")').first();
  await heroCta.hover();
  mark('WOW: CTA hover intensifies 3D spotlight glow');
  await sleep(2000);

  // 0:20 — Smooth scroll to #how (Agents propose / Gateway decides / Ledger remembers)
  await smoothScrollTo(page, '#how', 30);
  mark('Section #how in frame');
  await sleep(3200);

  // 0:28 — Scroll to #agents (8 specialized agents)
  await smoothScrollTo(page, '#agents', 28);
  mark('Section #agents roster visible');
  await sleep(2800);

  // 0:33 — Scroll to #trust (8 / 28 / SHA-256 / 30 days + connected ERP/payment tools)
  await smoothScrollTo(page, '#trust', 28);
  mark('WOW: Section #trust stats & 8 ERP/commerce connectors');
  await sleep(3200);

  // 0:38 — Scroll to bottom CTA card and click
  await smoothScrollTo(page, 0.78, 22);
  await sleep(800);
  const bottomCta = page.locator('button:has-text("[Enter the command center]")').last();
  await bottomCta.hover();
  await sleep(600);
  await bottomCta.click();
  mark('Clicked CTA -> Login screen opened');
  await sleep(1200);

  await finalizeScene(page);
})();
