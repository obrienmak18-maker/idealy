import assert from "node:assert/strict";
import {
  FREE_GENERATION_LIMIT_DEFAULT,
  FREE_GENERATION_LIMIT_MAX,
  resolveFreeGenerationLimit,
} from "../lib/idealy/free-quota-policy";

assert.equal(FREE_GENERATION_LIMIT_DEFAULT, 200);
assert.equal(FREE_GENERATION_LIMIT_MAX, 200);
assert.equal(resolveFreeGenerationLimit(undefined), 200);
assert.equal(resolveFreeGenerationLimit("200"), 200);
assert.equal(resolveFreeGenerationLimit("500"), 200);
assert.equal(resolveFreeGenerationLimit("25"), 25);
assert.equal(resolveFreeGenerationLimit("0"), 200);
assert.equal(resolveFreeGenerationLimit("invalid"), 200);

console.log(
  "Free generation quota is capped at the 200-point free-plan allocation."
);
