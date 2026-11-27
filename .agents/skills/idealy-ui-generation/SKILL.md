---
name: idealy-ui-generation
description: Plan and build clear, accessible, responsive web product interfaces with a coherent visual system and truthful interaction states.
license: Idealy-First-Party
metadata:
  author: Idealy
  version: "1.0.0"
---

# Idealy UI Generation

Use this guidance for user-facing web applications, dashboards, marketing pages, and responsive interface work.

## Design and architecture

- Translate the approved user request into a small set of user journeys, screens, and acceptance checks before implementation.
- Detect the selected framework, language, and existing UI stack from the approved plan and project files. Do not silently turn a Python, Rust, Go, Java, Vue, Svelte, Angular, or other project into React/Vite.
- Use the applicable installed design-system/UI skill and the project's existing component library. Prefer that stack's native conventions; add a dependency only when it materially helps and the project can install it.
- Choose a clear visual hierarchy, a consistent spacing and typography scale, and a small semantic color system. Reuse the project's existing tokens and components when they are sound.
- Define design foundations as primitive values → semantic tokens → component tokens. Record chosen colors, typography, spacing, radii, elevation, motion, responsive breakpoints, and component states in `.idealy/design-system.md` before building multiple screens.
- Design the complete state of important controls: default, hover, keyboard focus, active, disabled, loading, success, empty, and error where applicable.
- Keep primary actions obvious and secondary actions quiet. Avoid decorative controls that do not do real work.
- Make each page understandable without repeating the same title, navigation, or context in multiple stacked bars.

## Responsive and accessible behavior

- Use the available container width and actual content constraints. Do not merely shrink a desktop composition to fit a phone.
- Give narrow screens a focused navigation and editing flow; keep the active task visible and make secondary tools contextual.
- Support keyboard navigation, visible focus, semantic labels, adequate contrast, and touch targets that are comfortable to activate.
- Respect reduced-motion preferences. Use brief motion to clarify state changes, not to delay work.

## Implementation

- Match the current project's framework, language, package manager, component conventions, and design tokens. Do not add a new UI stack unless the approved plan requires it.
- Choose execution by capability: use browser WebContainers for compatible Node.js web projects; use the configured isolated language worker for Python, Rust, Go, Java, or another server/runtime project. State clearly when a worker or interactive preview is not configured.
- Connect every visible action to a real handler or present it as unavailable. Never invent saved, generated, connected, or published states.
- Preserve working behavior and existing project decisions. Make the smallest coherent change that satisfies the approved scope.
- Keep loading, empty, and error states useful and honest.

## Review

- Check the interface at its real container widths, including a narrow phone, portrait tablet, and desktop.
- Verify the primary journey, keyboard behavior, focus state, and one failure path.
- Report only behavior supported by executed checks or visible evidence.
