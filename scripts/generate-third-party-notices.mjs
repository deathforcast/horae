import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, 'package.json'));
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const names = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})];
const licenseNames = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'LICENCE.md'];

function readLicense(name) {
  const dir = dirname(require.resolve(`${name}/package.json`));
  for (const file of licenseNames) {
    const path = resolve(dir, file);
    if (!existsSync(path)) continue;
    return { path, text: readFileSync(path, 'utf8').trim() };
  }
  return null;
}

const sections = names.map((name) => {
  const manifest = JSON.parse(readFileSync(require.resolve(`${name}/package.json`), 'utf8'));
  const license = readLicense(name);
  if (license) {
    const from = relative(root, license.path);
    return [
      `## ${name} ${manifest.version}`,
      '',
      `License: ${manifest.license}`,
      '',
      `Copied from \`${from}\`.`,
      '',
      license.text,
    ].join('\n');
  }
  if (manifest.license !== 'MIT' || manifest.repository?.url !== 'https://github.com/expo/expo.git') {
    throw new Error(`${name} has no LICENSE file`);
  }
  const expoLicense = readLicense('expo');
  if (!expoLicense) throw new Error('expo has no LICENSE file');
  return [
    `## ${name} ${manifest.version}`,
    '',
    'License: MIT (declared in package.json)',
    '',
    'This package does not publish a LICENSE file. It is part of https://github.com/expo/expo.',
    'The MIT text below is copied from `node_modules/expo/LICENSE`.',
    '',
    expoLicense.text,
  ].join('\n');
});

const body = [
  '# Third-party notices',
  '',
  'Horae is proprietary. The packages below are the direct dependencies in package.json.',
  'Regenerate this file with `node scripts/generate-third-party-notices.mjs`.',
  '',
  sections.join('\n\n'),
  '',
].join('\n');

writeFileSync(resolve(root, 'THIRD_PARTY_NOTICES'), body);
console.log(`Wrote THIRD_PARTY_NOTICES for ${names.length} packages.`);
