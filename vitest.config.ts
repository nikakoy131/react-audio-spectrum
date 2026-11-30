import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

// Tests run in real Chromium: canvas and Web Audio are not worth mocking.
export default defineConfig({
  test: {
    include: ['test/**/*.test.tsx'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({
        launchOptions: {
          // let the tests start <audio> without a click
          args: ['--autoplay-policy=no-user-gesture-required'],
        },
      }),
      instances: [{ browser: 'chromium' }],
    },
  },
});