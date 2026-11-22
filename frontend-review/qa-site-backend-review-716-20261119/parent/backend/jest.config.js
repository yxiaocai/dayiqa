const fs = require('fs');
const path = require('path');

/** 纯 ESM 依赖（remark / micromark / unified 全家）：jest 的 CJS 运行时不能直接 require，交给 ts-jest 转换 */
function esmPackages(roots) {
  const seen = new Set();
  const esm = new Set();
  const find = (name, from) => {
    // 按 node 的解析顺序：先找 from/node_modules，再逐级往上
    for (let dir = from; ; dir = path.dirname(dir)) {
      const f = path.join(dir, 'node_modules', name, 'package.json');
      if (fs.existsSync(f)) return f;
      if (dir === path.dirname(dir) || dir === path.dirname(__dirname)) return null;
    }
  };
  const walk = (name, from) => {
    const f = find(name, from);
    if (!f || seen.has(f)) return;
    seen.add(f);
    const pj = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (pj.type === 'module') esm.add(name);
    for (const d of Object.keys(pj.dependencies || {})) walk(d, path.dirname(f));
  };
  roots.forEach((r) => walk(r, __dirname));
  return [...esm];
}
const ESM = esmPackages(['unified', 'remark-parse', 'remark-gfm', 'remark-math']);

/** @type {import('jest').Config} */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/**/*.e2e-spec.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json', diagnostics: { ignoreCodes: [151001] } }],
    '^.+\\.m?js$': ['ts-jest', { tsconfig: { allowJs: true, module: 'commonjs', target: 'ES2022', esModuleInterop: true }, diagnostics: false }],
  },
  transformIgnorePatterns: [`/node_modules/(?!(?:${ESM.join('|')})/)`],
  globalSetup: '<rootDir>/test/global-setup.ts',
  globalTeardown: '<rootDir>/test/global-teardown.ts',
  setupFiles: ['<rootDir>/test/env.ts'],
  testTimeout: 30000,
};
