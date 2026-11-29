// Scene 4: Demo Mode — Autonomous 8-Agent Pipeline, Deterministic ERPNext Core & All Pages (1:15–2:10)
// Run `python demo-video/seed_demo_data.py --mode workspace` before recording Scenes 4-5!

import { clickSidebar, ensureLoggedIn, finalizeScene, launchCleanScene, sleep } from './_helpers';

(async () => {
  const { page, mark } = await launchCleanScene('scene4_demo', { useAuth: true });

  await ensureLoggedIn(page);
  await sleep(1000);
  mark('Command Overview loaded');

  // ── 1:15 — Order Intake & TopHeader Pipeline Strip ────────────────────────
  await clickSidebar(page, 'Order intake');
  await sleep(1500);
  mark('Order Intake page & TopHeader 10-stage pipeline strip');

  // Submit a live catalog order right from Order Intake (or inspect existing)
  const submitBtn = page.locator('button:has-text("Submit order & launch agent workflow")').first();
  if (await submitBtn.isVisible().catch(() => false)) {
    await submitBtn.click();
    mark('Submitted live B2B order through 8-agent pipeline');
    await sleep(2200);
  } else {
    await sleep(1500);
  }

  // ── 1:25 — Overview, Growth Engine, Work & Inventory ──────────────────────
  await clickSidebar(page, 'Overview');
  await sleep(1800);
  mark('Overview KPIs + Cash Actual vs Forecast chart');

  await clickSidebar(page, 'Growth engine');
  await sleep(1500);
  mark('Growth engine pipeline & bookings');

  await clickSidebar(page, 'Work');
  await sleep(1400);
  mark('Work / Manufacturing projects');

  await clickSidebar(page, 'Inventory');
  await sleep(1400);
  mark('Inventory raw-material stock');

  // ── 1:36 — Deterministic ERP Core: Payments, Invoices & TaxGuard ──────────
  await clickSidebar(page, 'Payments');
  await sleep(1600);
  mark('WOW: Payments Ledger — deterministic double-entry transactions');

  await page.locator('button:has-text("Invoices")').first().click();
  await sleep(1600);
  mark('Invoices tab — KYB IBAN match & VAT totals');

  await page.locator('button:has-text("Tax & statements")').first().click();
  await sleep(1800);
  mark('WOW: Income Statement, Balance Sheet & TaxGuard VAT rules');

  // ── 1:49 — IoT Command & Governance HITL Approval ─────────────────────────
  await clickSidebar(page, 'IoT command');
  await sleep(1500);
  const intrusionBtn = page.locator('button:has-text("Simulate intrusion"), button:has-text("Simulate Intrusion")').first();
  if (await intrusionBtn.isVisible().catch(() => false)) {
    await intrusionBtn.click();
    mark('Triggered Modbus intrusion gate on IoT zone');
    await sleep(1500);
  }

  await clickSidebar(page, 'Governance');
  await sleep(1500);
  const approveBtn = page.locator('button:has-text("Approve")').first();
  if (await approveBtn.isVisible().catch(() => false)) {
    await approveBtn.click();
    mark('WOW: Owner Approve signed with cryptographic SHA-256 hash');
    await sleep(2000);
  }

  // ── 2:00 — Decision Explorer "Why?", 3D Workflow & 3D Voice Guide ─────────
  await clickSidebar(page, 'Decisions');
  await sleep(1200);
  const whyBtn = page.locator('button:has-text("Why did you do this?")').first();
  if (await whyBtn.isVisible().catch(() => false)) {
    await whyBtn.click();
    mark('WOW: Structured Audit Explanation panel opened');
    await sleep(1800);
  }

  await clickSidebar(page, 'Workflow model');
  await sleep(2400);
  mark('WOW: 3D Workflow Engine animating live traces');

  // Open the 3D Talking Voice Guide Avatar from the header button
  const guideBtn = page.locator('button[title="Toggle 3D Talking Voice Guide Assistant"]').first();
  if (await guideBtn.isVisible().catch(() => false)) {
    await guideBtn.click();
    mark('WOW: 3D Voice Guide Assistant face avatar opened');
    await sleep(2800);
  }

  await finalizeScene(page);
})();
