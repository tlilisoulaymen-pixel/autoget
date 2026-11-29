// Scene 1: Hook + Dark Horizon Preview (0:00–0:12)
// Title card (0:00–0:05) is generated in Science Gothic by assemble.sh / generate_cards.py;
// this script captures the sleek dark command backdrop + hero preview (0:05–0:12).

import { BASE_URL, finalizeScene, launchCleanScene, sleep } from './_helpers';

(async () => {
  const { page, mark } = await launchCleanScene('scene1_hook');

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  mark('Loaded landing preview for hook cut');
  await sleep(1800);

  // Subtle hover over the CTA to illuminate the Spline robot gold glow
  const cta = page.locator('button:has-text("[Enter the command center]")').first();
  if (await cta.isVisible()) {
    await cta.hover();
    mark('Hovered CTA — spotlight wake effect');
  }
  await sleep(3200);

  // Gentle scroll slightly down to frame the three architecture pillars
  await page.evaluate(() => window.scrollBy({ top: 180, behavior: 'smooth' }));
  mark('Micro scroll framing the three-pillar status bar');
  await sleep(2200);

  await finalizeScene(page);
})();
