import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3100";
const url = "http://127.0.0.1:54888";
export default defineConfig({
  testMatch: "**/*.spec.mjs",
  workers: 1,
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: [
    { command: "node fixture.mjs", url },
    {
      command: "../node_modules/.bin/next start .. -H 127.0.0.1 -p 3100",
      url: baseURL,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: url,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test",
      },
    },
  ],
});
