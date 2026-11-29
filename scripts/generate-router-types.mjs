import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
process.env.EXPO_ROUTER_APP_ROOT = resolve(root, 'app');

const { requireContext } = require('expo-router/internal/testing');
const { EXPO_ROUTER_CTX_IGNORE } = require('expo-router/_ctx-shared');
const { getTypedRoutesDeclarationFile } = require(
  resolve(root, 'node_modules/expo/node_modules/@expo/cli/node_modules/@expo/router-server/build/typed-routes/generate.js'),
);

const ctx = requireContext(process.env.EXPO_ROUTER_APP_ROOT, true, EXPO_ROUTER_CTX_IGNORE);
const declaration = getTypedRoutesDeclarationFile(ctx);
if (!declaration) {
  console.error('Could not generate Expo Router types');
  process.exit(1);
}

const typesDir = resolve(root, '.expo/types');
rmSync(typesDir, { recursive: true, force: true });
mkdirSync(typesDir, { recursive: true });
writeFileSync(resolve(typesDir, 'router.d.ts'), declaration);
writeFileSync(
  resolve(root, 'expo-env.d.ts'),
  '/// <reference types="expo/types" />\n\n// NOTE: This file should not be edited and should be in your git ignore\n',
);
