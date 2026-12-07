import { defineConfig } from "vitest/config";
import path from "node:path";
import os from "node:os";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30000,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://drm:drm_dev_pw@localhost:5432/drmobiles_test",
      TRACKING_LINK_SECRET: "test-secret-test-secret-test-secret-123",
      APP_BASE_URL: "http://localhost:3000",
      TOTP_ENC_KEY: "dGVzdC1rZXktdGVzdC1rZXktdGVzdC1rZXktMzJieXQ=",
      RAZORPAY_WEBHOOK_SECRET: "rzp_webhook_secret",
      // Test uploads go to a temp folder, never the project's storage/.
      UPLOAD_DIR: path.join(os.tmpdir(), "drm-test-uploads"),
      PRIVATE_UPLOAD_DIR: path.join(os.tmpdir(), "drm-test-private"),
    },
  },
});
