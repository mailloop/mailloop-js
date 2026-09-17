import { config } from "dotenv";
import { resolve } from "path";

// Load environment variables
config({ path: resolve(__dirname, "../.env") });
config({ path: resolve(__dirname, "../../../.env") });

// Validate required environment variables
const API_KEY = process.env.MAILLOOP_API_KEY;

if (!API_KEY) {
  // Not fatal: tests/unit stub `fetch` and need no API. The integration tests
  // get their client from getTestClient(), which throws a clear error without a key.
  console.warn("\n⚠️  MAILLOOP_API_KEY not found: integration tests will fail, unit tests run.");
  console.warn("   Create a .env file in packages/sdk-js/ with MAILLOOP_API_KEY=ml_your_api_key_here\n");
}

if (API_KEY) console.log(`\n🔑 Using API key: ${API_KEY.substring(0, 12)}...`);
console.log(`🌐 Base URL: ${process.env.MAILLOOP_BASE_URL || "http://localhost:4000/api/v1"}\n`);
