/**
 * Phase 9C: Consolidated Functional & Security Regression Runner
 *
 * Usage:
 *   node scripts/testPhase9C.js --unit-only   (safe sandbox/CI unit checks + Python + React build)
 *   node scripts/testPhase9C.js               (full local integration + Python + React build)
 *
 * Includes process-local DNS resolver configuration for Windows MongoDB SRV
 * (`8.8.8.8`, `8.8.4.4`) propagated into every spawned Node child process.
 */

const fs = require('fs');
const path = require('path');
const dns = require('dns');
const assert = require('assert');
const { spawnSync } = require('child_process');

const UNIT_ONLY = process.argv.includes('--unit-only');
const SKIP_BUILD = process.argv.includes('--skip-build');
const ROOT = path.join(__dirname, '..');

if (!UNIT_ONLY) {
    dns.setServers(['8.8.8.8', '8.8.4.4']);
}

const results = [];

function recordResult(name, status, detail = '') {
    results.push({ name, status, detail });
    const icon = status === 'PASS' ? '[PASS]' : status === 'SKIP' ? '[SKIP]' : '[FAIL]';
    console.log(`${icon} ${name}${detail ? ` — ${detail}` : ''}`);
}

function runNodeScript(label, scriptRelPath, extraArgs = []) {
    const absScript = path.join(ROOT, scriptRelPath);
    const bootstrapArgs = UNIT_ONLY
        ? [absScript, ...extraArgs]
        : [
            '-e',
            "require('dns').setServers(['8.8.8.8','8.8.4.4']); process.argv = [process.execPath, ...process.argv.slice(1)]; require(process.argv[1]);",
            absScript,
            ...extraArgs
        ];

    const proc = spawnSync(process.execPath, bootstrapArgs, {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: 'pipe'
    });

    if (proc.status === 0) {
        recordResult(label, 'PASS');
        return true;
    }

    const tail = String(proc.stderr || proc.stdout || '').trim().split(/\r?\n/).slice(-6).join(' | ');
    recordResult(label, 'FAIL', tail || `Exit code ${proc.status}`);
    return false;
}

function runCommandStep(label, command, args, cwd = ROOT) {
    const proc = spawnSync(command, args, {
        cwd,
        encoding: 'utf8',
        shell: process.platform === 'win32',
        stdio: 'pipe'
    });

    if (proc.status === 0) {
        recordResult(label, 'PASS');
        return true;
    }

    const tail = String(proc.stderr || proc.stdout || '').trim().split(/\r?\n/).slice(-6).join(' | ');
    recordResult(label, 'FAIL', tail || `Exit code ${proc.status}`);
    return false;
}

function runFrontendIntegrityCheck() {
    try {
        const appJsx = fs.readFileSync(path.join(ROOT, 'frontend', 'src', 'App.jsx'), 'utf8');
        const expectedRoutes = [
            'tasks', 'calendar', 'history', 'analytics', 'reports',
            'focus', 'notifications', 'assistant', 'settings'
        ];
        for (const route of expectedRoutes) {
            assert(appJsx.includes(`path="${route}"`), `Missing route "${route}" in App.jsx`);
        }

        const uiIndex = fs.readFileSync(path.join(ROOT, 'frontend', 'src', 'components', 'ui', 'index.jsx'), 'utf8');
        assert(uiIndex.includes('previousFocusRef'), 'Modal must preserve and restore focus');
        assert(uiIndex.includes("e.key === 'Tab'"), 'Modal must trap Tab navigation');
        assert(uiIndex.includes("e.key === 'Escape'"), 'Modal must close on Escape');

        recordResult('Frontend Routes & Modal Accessibility Check', 'PASS');
        return true;
    } catch (err) {
        recordResult('Frontend Routes & Modal Accessibility Check', 'FAIL', err.message);
        return false;
    }
}

(function main() {
    console.log(`=== TaskFlow Phase 9C Regression Runner (${UNIT_ONLY ? 'UNIT-ONLY' : 'FULL INTEGRATION'}) ===`);

    runFrontendIntegrityCheck();

    const unitArg = UNIT_ONLY ? ['--unit-only'] : [];
    runNodeScript('Phase 7 Security, Redis, Swagger & Demo Suite', 'scripts/testPhase7.js', unitArg);
    runNodeScript('Phase 8 AI Smart Study Planner Suite', 'scripts/testPhase8.js', unitArg);
    runNodeScript('Phase 8A Task Reports & Export Suite', 'scripts/testPhase8A.js', unitArg);
    runNodeScript('Phase 8B Entry Point & Audit Suite', 'scripts/testPhase8B.js', []);
    runNodeScript('Phase 9A Security & Reliability Suite', 'scripts/testPhase9A.js', unitArg);

    runCommandStep(
        'Python AI Microservice Unit & Security Tests',
        'python',
        ['-m', 'unittest', 'discover', '-s', 'tests', '-v'],
        path.join(ROOT, 'ai-service')
    );

    if (SKIP_BUILD) {
        recordResult('React Production Build (npm run build:react)', 'SKIP', '--skip-build specified');
    } else {
        runCommandStep('React Production Build (npm run build:react)', 'npm', ['run', 'build:react'], ROOT);
    }

    const passed = results.filter((r) => r.status === 'PASS').length;
    const failed = results.filter((r) => r.status === 'FAIL').length;
    const skipped = results.filter((r) => r.status === 'SKIP').length;

    console.log('\n=== Phase 9C Summary ===');
    console.log(`PASS: ${passed} | FAIL: ${failed} | SKIP: ${skipped}`);

    if (failed > 0) {
        process.exit(1);
    }
    process.exit(0);
})();
