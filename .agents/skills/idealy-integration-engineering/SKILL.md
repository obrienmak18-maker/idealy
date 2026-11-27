---
name: idealy-integration-engineering
description: Design secure application architecture and connect authentication, APIs, data stores, and external integrations without fabricating access or success.
license: Idealy-First-Party
metadata:
  author: Idealy
  version: "1.0.0"
---

# Idealy Integration Engineering

Use when the approved application needs a backend, authentication, persistent data, or an external service.

## Plan first

- Keep the selected framework and existing backend architecture unless the approved plan explicitly changes them.
- Treat the selected language and runtime as first-class: retain Python, Rust, Go, Java, Node, or another approved stack and its conventional project structure instead of translating it to the default frontend scaffold.
- Identify data ownership, identity boundaries, required endpoints, validation, failure handling, and the minimum permissions each operation needs.
- Separate provider instructions from actual tool access, connected accounts, credentials, and user authorization. Mentioning a service never grants access to it.

## Secure implementation

- Keep secrets on the server. Never place API keys, OAuth secrets, or service-role credentials in generated client files, logs, or project memory.
- Validate user input and resource ownership at the server boundary. Use existing canonical endpoints instead of creating a competing persistence path.
- For external actions, use only configured connectors and follow their authorization/confirmation flow. Do not claim an integration is connected without a real connection result.
- Represent loading, success, permission denial, network failure, and conflict as distinct states. Do not turn a failed request into a success-shaped UI.
- Preserve authentication, account switching, and existing data contracts when modifying an application.

## Verification

- Compile with the project's native toolchain in its isolated worker (for example, Python syntax compilation, `cargo check`, `go build`, Maven, or Gradle). A successful compile does not prove a live preview or external service is running.
- Exercise the real request path and inspect HTTP status and response shape.
- Cover unauthorized access, invalid input, stale data or conflicts, and successful persistence where applicable.
- State clearly when a live provider account or environment variable is unavailable; never substitute a mock result while calling it production behavior.
