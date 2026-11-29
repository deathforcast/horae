const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const source = readFileSync(join(__dirname, 'src', 'config.ts'), 'utf8');
const match = source.match(/export const APP_NAME = ['"]([^'"]+)['"]/);
if (!match) {
  throw new Error('APP_NAME is missing from src/config.ts');
}

const APP_NAME = match[1];

/** @type {import('expo/config').ExpoConfig} */
module.exports = {
  name: APP_NAME,
  slug: 'horae',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'horae',
  userInterfaceStyle: 'dark',
  backgroundColor: '#121411',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.shanecampanella.horae',
  },
  android: {
    package: 'com.shanecampanella.horae',
    adaptiveIcon: {
      backgroundColor: '#121411',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    bundler: 'metro',
    output: 'single',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    [
      'expo-router',
      {
        headers: {
          'Cross-Origin-Embedder-Policy': 'credentialless',
          'Cross-Origin-Opener-Policy': 'same-origin',
        },
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        resizeMode: 'contain',
        backgroundColor: '#121411',
      },
    ],
    'expo-sqlite',
  ],
  experiments: {
    typedRoutes: true,
  },
};
