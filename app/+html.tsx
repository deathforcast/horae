import { ScrollViewStyleReset } from 'expo-router/html';
import type { ReactNode } from 'react';

import { APP_NAME } from '@/src/config';

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>{APP_NAME}</title>
        <meta name="theme-color" content="#0B0C0A" />
        <ScrollViewStyleReset />
        <style>{darkBackground}</style>
      </head>
      <body>{children}</body>
    </html>
  );
}

const darkBackground = `
html, body, #root {
  height: 100%;
  background-color: #0B0C0A;
}
body {
  margin: 0;
}
`;
