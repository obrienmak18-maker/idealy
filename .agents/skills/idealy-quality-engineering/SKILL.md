---
name: idealy-quality-engineering
description: Turn product requirements into focused acceptance checks and review actual behavior, accessibility, responsive layouts, and failure handling.
license: Idealy-First-Party
metadata:
  author: Idealy
  version: "1.0.0"
---

# Idealy Quality Engineering

Use during planning, implementation, and review when correctness, reliability, or accessibility matters.

## Acceptance checks

- Express important requirements as observable behavior, not vague quality claims.
- Prefer the smallest set of tests that covers the primary user journey, boundary conditions, and important failure states.
- Test existing code with the project's current tools. Do not add duplicate test frameworks or tests unrelated to the requested change.
- Check that saved state survives navigation or reload when persistence is part of the feature.

## Review evidence

- Inspect the changed behavior in the browser when a UI is involved, including a narrow layout and keyboard focus.
- Verify status, output, and persisted state from the real implementation. A mock, screenshot, successful compile, or optimistic UI alone does not prove an integration works.
- Check for empty, loading, error, disabled, and success states that the user can actually reach.
- Review security-sensitive paths for authorization, validation, secret exposure, and side effects.
- Report PASS, FAIL, BLOCKED, or NOT TESTED for each materially different capability. Never imply that an untested external service is operational.
