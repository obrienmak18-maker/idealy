import assert from "node:assert/strict";
import { isRetryableModelError } from "../lib/ai/failover";

const resetError = Object.assign(new Error("read ECONNRESET"), {
  code: "ECONNRESET",
});
const wrappedFetchError = new TypeError("fetch failed", {
  cause: resetError,
});

assert.equal(
  isRetryableModelError(wrappedFetchError),
  true,
  "A nested ECONNRESET cause must allow failover to the next configured model."
);

const wrappedProviderError = new Error("provider request failed", {
  cause: { message: "upstream temporarily unavailable", status: 503 },
});
assert.equal(
  isRetryableModelError(wrappedProviderError),
  true,
  "A nested retryable HTTP status must trigger failover."
);

assert.equal(
  isRetryableModelError(new Error("The model rejected this prompt.")),
  false,
  "Permanent model errors must not be treated as transient network failures."
);

console.log(
  "AI failover detects nested transient network and provider errors."
);
