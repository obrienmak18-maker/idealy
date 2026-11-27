---
name: idealy-dsh-engineering-standards
description: Distilled engineering quality standards for Idealy-generated applications covering error handling, responsive UI, client UX, prose standards, and performance optimization.
license: Idealy-First-Party
metadata:
  author: Idealy
  version: "1.0.0"
---

# Idealy Engineering Standards

These standards apply whenever Idealy generates, reviews, or improves application code.

## 1. Error Handling

- **Typed errors**: Every thrown error must have a clear type or code property. Never throw raw strings.
- **User-visible messages**: Always provide a localized, actionable next step. Never expose stack traces or internal identifiers to end users.
- **Recovery**: Operations that can fail (network, storage, auth) must offer retry, fallback, or graceful degradation. Never swallow failures into fake success states.
- **Ownership**: Each error must have exactly one handler. Do not catch-and-ignore unless the operation is explicitly non-critical.

## 2. Responsive UI

- **Minimum viewport**: 390px width. Never produce layouts that overflow horizontally below this width.
- **Touch targets**: Minimum 44×44px on touch devices. Use `@media (pointer: coarse)` to enforce a 16px minimum font size on inputs.
- **Hover effects**: Gate hover-only styles behind `@media (hover: hover)`. Mobile users must never miss interactive affordances.
- **Breakpoints**: Mobile-first CSS. Use `sm:`, `md:`, `lg:` Tailwind breakpoints consistently.
- **Text**: Never truncate text that the user needs to read. Use `line-clamp` only on preview/summary text with a "show more" affordance.

## 3. Client UX

- **Semantic tokens**: Use CSS custom properties or Tailwind's design token layer for colors, spacing, and typography. Never hardcode hex values inline.
- **Dark + Light**: Every generated UI must be readable in both themes. Test contrast ratios.
- **Font weight**: Prefer weight ≤ 500 for body text in new feature CSS. Reserve 600–700 for headings and emphasis.
- **Popovers and modals**: Must be dismissable (Escape key + click-outside), unclipped by parent overflow, and viewport-fitting on mobile.
- **Loading states**: Show skeleton or spinner during async operations. Never display stale data as current.

## 4. Prose Standards

- **Locale ownership**: All user-facing strings live in locale dictionaries (`locales/*.json` or `i18n.ts`). Never hardcode display text in JSX.
- **Conciseness**: Button labels ≤ 3 words. Error messages: 1 sentence problem + 1 sentence action.
- **Consistency**: Use the same term for the same concept across the entire application.

## 5. Performance

- **Bundle size**: Lazy-load routes and heavy components. Never import large libraries at the top level if they're only used in one view.
- **Images**: Always specify `width` and `height` attributes. Use `loading="lazy"` for below-fold images.
- **Re-renders**: Memoize expensive computations with `useMemo`. Avoid creating new object/array literals in render.
- **Network**: Debounce user input that triggers API calls (300ms minimum). Cache API responses when appropriate.

## 6. Accessibility

- **Semantic HTML**: Use `<button>` for actions, `<a>` for navigation, `<nav>` for navigation landmarks, `<main>` for primary content.
- **ARIA labels**: Every interactive element without visible text must have `aria-label`.
- **Focus management**: Modal open → focus first interactive element. Modal close → restore focus to trigger.
- **Color contrast**: Minimum 4.5:1 for normal text, 3:1 for large text (WCAG AA).
