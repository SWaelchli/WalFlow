# Changelog

All notable changes to the WälFlow project will be documented in this file.

---

## [0.2.5] - Unreleased

- **Pump curve from datasheet points**: Centrifugal pumps now accept a table of `(flow, head)` datasheet points (3–50 points) with clipboard paste (tab, semicolon, comma, or space separated, European decimal commas, header skipping, extra-column trimming, and per-table flow/head units). Fitted with shape-preserving PCHIP interpolation and smooth $C^1$ extrapolation tails; duty-point mode stays the default with no file format change. Results plot the datasheet points and flag extrapolated operating points.
