// Scene 6: Agent Network Pull-Back for Closing Card Transition (2:45–3:00)
// Outro card (AUTOGET logo orange on black, Science Gothic, Team AUTOCORP) is blended by assemble.sh.

import { clickSidebar, ensureLoggedIn, finalizeScene, launchCleanScene, sleep } from './_helpers';

(async () => {
  const { page, mark } = await launchCleanScene('scene6_closing', { useAuth: true });

  await ensureLoggedIn(page);
  await clickSidebar(page, 'Agent architecture');
  mark('Agent architecture closing frame');
  await sleep(2500);

  await page.locator('button:has-text("Bus Replay Graph")').click().catch(() => {});
  mark('Bus Replay Graph animated loop');
  await sleep(3000);

  await finalizeScene(page);
})();
