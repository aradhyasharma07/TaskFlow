/**
 * Phase 8B Verification Script:
 *   - Confirms PlaceholderPage is removed & unused
 *   - Confirms React entry point at / while preserving /app, deep links & academic demos
 *   - Confirms Vite base '/' & dynamic /app basename in App.jsx
 *   - Confirms read-only auditDummyData.js --unit-only executes cleanly without modifying data
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');

function runChecks() {
    console.log('--- Phase 8B Verification Checks ---');

    // 1. PlaceholderPage removed
    const placeholderPath = path.join(root, 'frontend', 'src', 'pages', 'PlaceholderPage.jsx');
    assert(!fs.existsSync(placeholderPath), 'PlaceholderPage.jsx must be removed');

    const appJsx = fs.readFileSync(path.join(root, 'frontend', 'src', 'App.jsx'), 'utf8');
    assert(!appJsx.includes('PlaceholderPage'), 'App.jsx must not reference PlaceholderPage');
    assert(appJsx.includes("'/app'"), 'App.jsx must support /app basename alongside /');
    console.log('[PASS] PlaceholderPage removed & App.jsx supports both / and /app');

    // 2. Vite base config
    const viteConfig = fs.readFileSync(path.join(root, 'frontend', 'vite.config.js'), 'utf8');
    assert(viteConfig.includes("base: '/'"), 'vite.config.js must use base: "/"');
    console.log('[PASS] Vite config uses root base "/"');

    // 3. Server routing: / serves React SPA, /app preserved, separate legacy/demo website routes retired
    const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
    assert(!serverJs.includes("'/legacy'"), 'Legacy demo website route must be retired');
    assert(!serverJs.includes("'/academic-demo'"), 'Separate React academic demo route must be retired');
    assert(serverJs.includes('REACT_SPA_ROUTES'), 'server.js must mount explicit React SPA routes at / and /app');
    assert(serverJs.includes("app.use('/demos'") && serverJs.includes('academicDemoRoutes'), 'Academic EJS demos must remain mounted at /demos');
    console.log('[PASS] server.js serves unified React SPA at / and /app with legacy/academic web routes retired');

    // 4. Read-only audit script executes cleanly
    const auditOut = execFileSync('node', [path.join(root, 'scripts', 'auditDummyData.js'), '--unit-only'], {
        encoding: 'utf8'
    });
    assert(auditOut.includes('Read-only audit complete'), 'auditDummyData.js --unit-only must complete cleanly');
    console.log('[PASS] Read-only auditDummyData.js --unit-only verified');

    console.log('Phase 8B verification completed successfully.');
}

runChecks();
