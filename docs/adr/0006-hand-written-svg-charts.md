# 6. Charts in hand-written SVG

Status: accepted

## Context

Insights and Today are built around a handful of charts: a progress ring, the Life Wheel radar, a yearly
heatmap, sparklines and a small area chart. They are the visual identity of the product, they animate
(the ring fills, the radar morphs between assessments), and they must look right on a phone in both
themes. The web has a budget of 200 KB of gzipped JavaScript for the initial load, checked in CI.
General-purpose chart libraries cost a large share of that on their own, and styling them to follow
design tokens usually means fighting their defaults.

## Decision

Draw the charts as React components that render SVG directly, in `apps/web/src/ui`. Geometry (scales,
arcs, polygon points, heatmap cells) is plain functions with unit tests. Colors and sizes come from the
design tokens; motion uses the animation library the rest of the app already uses.

## Consequences

- A chart costs a few hundred bytes instead of tens of kilobytes, and only on the routes that use it.
- Full control of look and motion; charts follow the theme because they use the same CSS variables.
- Accessibility is ours to do: each chart needs a text alternative and must not rely on color alone.
- No axes, legends, zoom or tooltips for free. Each new chart type is a small piece of work, which is
  acceptable for five fixed shapes and would not be for a dashboard builder.

## Alternatives considered

- **Recharts or Chart.js.** Fast to start; tens of kilobytes, and their defaults are not our design.
- **D3.** Flexible, and tree-shakeable to its scale and shape modules, but it wants to own the DOM,
  which clashes with React, and we need little more than an arc and a linear scale.
- **Canvas.** Better for thousands of points; worse for crisp text, theming and accessibility at the
  sizes used here.
