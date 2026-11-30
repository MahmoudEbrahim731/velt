---
name: ux-craft
description: Velt v1.1 visual identity, typography, anti-AI restraint, and 60fps hardware-accelerated motion rules.
---

# Velt Design System & UX Craft

## 1. Unified Brand Palette (Strictly Anti-AI)

### Dark Mode (Default)
- **Canvas:** `#121214` (deep obsidian)
- **Elevated Surfaces / Cards / Popovers:** `#1A1A1E`
- **Hairline Borders:** `#2A2A2E` (crisp 1px)
- **Primary Text:** `#ECECEF`
- **Muted / Metadata Text:** `#8E8E93`
- **Primary Accent:** `#4F6CC7` / `#5572D1` (calm brand cobalt aligned with the minimalist Velt ribbon icon; hover `#435EB5`)
- **Active Selection Tint:** `rgba(79, 108, 199, 0.12)` paired with a crisp `2px` left accent bar (`#4F6CC7`) on focused list rows.
- **Search Match Highlight:** `rgba(79, 108, 199, 0.22)`
- **Forbidden:** No neon glows, no loud purple gradients, no SaaS card shadows, no decorative eyebrow labels.

### Light Mode (`Ctrl+D`)
- **Canvas:** `#F7F8FA`
- **Elevated Surfaces:** `#FFFFFF`
- **Hairline Borders:** `#E4E6EB`
- **Primary Text:** `#111827`
- **Muted Text:** `#6B7280`
- **Primary Accent:** `#4F6CC7` / `#435EB5` with `rgba(79, 108, 199, 0.10)` active selection tint.

## 2. Typography & Rhythm
- UI Sans: `Inter`, `Segoe UI Variable`, `Segoe UI`, `system-ui`.
- Monospace: `JetBrains Mono`, `Cascadia Code`, `Consolas` for code, color codes, shortcuts, and metadata.
- Always apply `tabular-nums` to counters, dimensions, file sizes, timestamps, and shortcut indices.
- Always apply `dir="auto"` to user/clipboard text containers for seamless Arabic/English bidirectional alignment.
- Scrollbars: ultra-thin (`5px`), transparent at rest, subtle thumb visible on container hover.

## 3. 60fps Hardware-Accelerated Motion
- Animate **only** `transform` and `opacity`.
- Standard easing: `130ms cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Never use `transition: all`.
- Honor `@media (prefers-reduced-motion: reduce)`.
- Zero layout shift when switching clipboard items or category tabs.
