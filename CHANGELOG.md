# Changelog

All notable changes to the WälFlow project will be documented in this file.

---

## [0.2.5] - Unreleased

- **Pump curve from datasheet points**: Centrifugal pumps now accept a table of `(flow, head)` datasheet points (3–50 points) with clipboard paste (tab, semicolon, comma, or space separated, European decimal commas, header skipping, extra-column trimming, and per-table flow/head units). Fitted with shape-preserving PCHIP interpolation and smooth $C^1$ extrapolation tails; duty-point mode stays the default with no file format change. Results plot the datasheet points and flag extrapolated operating points.
- **Sticky decoupled Inspector**: The right-side Inspector now starts collapsed on drawing load, opens (and re-opens) when clicking a component or pipe, and stays open when clicking empty canvas or pressing `Esc` in docked mode. Canvas selection is decoupled so `Delete`, `R`, and copy only act on actively selected items, while the inspected item keeps a subtle dashed indicator on the canvas and can be located by clicking its header title. Includes empty and multi-selection states, an always-enabled Inspector toggle, and `Esc` dismissal in overlay mode (< 1008 px).
