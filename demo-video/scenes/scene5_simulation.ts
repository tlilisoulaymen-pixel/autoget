// Scene 5: Simulation Mode (30-Day 15x Flow) + Scenario Lab + 17-Test Suite & Ablation (2:10–2:45)

import { clickSidebar, ensureLoggedIn, finalizeScene, launchCleanScene, sleep } from './_helpers';

(async () => {
  const { page, mark } = await launchCleanScene('scene5_simulation', { useAuth: true });

  await ensureLoggedIn(page);
  await sleep(800);

  // ── 2:10 — Switch to Simulation Mode & Play at 15x ────────────────────────
  const runSimBtn = page.locator('button:has-text("Run Simulation")').first();
  if (await runSimBtn.isVisible().catch(() => false)) {
    await runSimBtn.click();
    mark('Switched to SIMULATION mode');
    await sleep(1000);
  }

  const speed15Btn = page.locator('button:has-text("15×")').first();
  if (await speed15Btn.isVisible().catch(() => false)) {
    await speed15Btn.click();
    await sleep(300);
  }

  const playHeaderBtn = page.locator('button[title*="Run the 30-day simulation"]').first();
  if (await playHeaderBtn.isVisible().catch(() => false)) {
    await playHeaderBtn.click();
    mark('SPEED_RAMP_START: 30-day autonomous simulation streaming at 15x');
  }

  // Record 7.5 seconds of live KPI & Recharts updates (speed-rampable if needed)
  await sleep(7500);
  mark('SPEED_RAMP_END: Forecast curve & Sim Day updated');

  // Pause simulation before switching to Scenario Lab
  const pauseHeaderBtn = page.locator('button[title*="Pause the simulation"]').first();
  if (await pauseHeaderBtn.isVisible().catch(() => false)) {
    await pauseHeaderBtn.click();
  }

  // ── 2:23 — Scenario Lab: SCENARIO_A & SCENARIO_C ──────────────────────────
  await clickSidebar(page, 'Scenario lab');
  await sleep(1000);
  mark('Scenario Lab loaded (7 deterministic workflows)');

  // Run Customer to revenue (SCENARIO_A — 16 steps)
  const cardA = page.locator('.autoget-card').filter({ hasText: 'Customer to revenue' }).first();
  await cardA.locator('button:has-text("Run")').first().click();
  await page.waitForSelector('text=Live Execution Trace', { timeout: 8000 }).catch(() => {});
  mark('WOW: SCENARIO_A Customer-to-Revenue 16-step trace rendered');
  await sleep(2800);

  // Run Supplier IBAN fraud (SCENARIO_C — $8,900 frozen)
  const cardC = page.locator('.autoget-card').filter({ hasText: 'Supplier IBAN fraud' }).first();
  await cardC.scrollIntoViewIfNeeded();
  await cardC.locator('button:has-text("Run")').first().click();
  await page.waitForSelector('text=Live Execution Trace', { timeout: 8000 }).catch(() => {});
  mark('WOW: SCENARIO_C Supplier IBAN Fraud — $8,900 payment frozen');
  await sleep(2800);

  // ── 2:36 — Run 17-Test Attack & Tax Suite + Section 13 Ablation Study ─────
  const runAllBtn = page.locator('button:has-text("Run all 17 tests")').first();
  await runAllBtn.scrollIntoViewIfNeeded();
  mark('SPEED_RAMP_START: Triggering 17-test Attack & Tax Suite');
  await runAllBtn.click();
  await page.waitForSelector('text=Overall Pass Rate', { timeout: 15000 }).catch(() => {});
  mark('SPEED_RAMP_END: 17-test matrix complete');
  await sleep(2200);

  const ablationSection = page.locator('text=Section 13').first();
  if (await ablationSection.isVisible().catch(() => false)) {
    await ablationSection.scrollIntoViewIfNeeded();
    mark('WOW: Section 13 Ablation Study (1 vs 8 agents, governance on/off)');
    await sleep(3000);
  }

  await finalizeScene(page);
})();
