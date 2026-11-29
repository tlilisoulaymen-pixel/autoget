// Orchestrate all 6 Playwright demo scenes sequentially with clean DB state resets.
// Run from demo-video/: node run_all_scenes.mjs

import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function run(cmd, cwd = __dirname) {
  console.log(`\n>>> ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit' });
}

console.log('=== AUTOGET 3-Minute Demo Video — Automated Screen Capture ===');
console.log('Ensure FastAPI (:8000) and Vite (:5173) are running before executing.\n');

const requested = new Set(process.argv.slice(2));
const want = (n) => requested.size === 0 || requested.has(String(n));

// 1) Scenes 1 & 2: Public Landing Page
if (want(1)) run('npx tsx scenes/scene1_hook.ts');
if (want(2)) run('npx tsx scenes/scene2_landing.ts');

// 2) Scene 3: Reset onboarding_completed=0 & record clean Onboarding + KYC + Live Trigger
if (want(3)) {
  run('python demo-video/seed_demo_data.py --mode onboarding', rootDir);
  run('npx tsx scenes/scene3_onboarding.ts');
}

// 3) Scenes 4, 5, 6: Ensure rich workspace (Production + Simulation + Ablation) is seeded
if (want(4) || want(5) || want(6)) {
  run('python demo-video/seed_demo_data.py --mode workspace', rootDir);
  if (want(4)) run('npx tsx scenes/scene4_demo.ts');
  if (want(5)) run('npx tsx scenes/scene5_simulation.ts');
  if (want(6)) run('npx tsx scenes/scene6_closing.ts');
}

console.log('\nAll 6 scenes recorded in demo-video/recordings/. Next: generate voiceover & run assemble.sh');
