---
outline: false
---

<script setup>
import { data as groups } from "./settings.data";
</script>

# All settings

Every setting of a theme, in the order of the theme editor. This page is generated from the plugin's own list of settings, so it always matches the version it was built with.

- **Key** is the name to use in a note's `rhino-pdf` frontmatter, and in an exported theme file.
- **Note** says whether a note can override the setting from its frontmatter. Embedded fonts, the cover info fields and custom CSS are theme settings only: a note can point at neither a file of the vault nor a stylesheet.
- A **CSS length** is a number with a unit: `12pt`, `20mm`, `0.05em`. A **color** is a CSS color, `#1f4e79` or a name; quote it in YAML. A **font stack** is a CSS list of families: `'Archivo', sans-serif`.

Four more keys exist in the frontmatter only: `theme` (the theme to start from, by name or id), `coverInfo` (the frontmatter fields listed on the cover), `order` (the position of the note in a merged export) and `fileName` (the name of the PDF). See [Where settings live](../guide/configuration).

<template v-for="g in groups" :key="g.heading">
  <h2 :id="g.heading.toLowerCase().replace(/[^a-z0-9]+/g, '-')">{{ g.heading }}</h2>
  <p v-if="g.desc">{{ g.desc }}</p>
  <table>
    <thead>
      <tr><th>Setting</th><th>Key</th><th>Type</th><th>Default</th><th>Note</th></tr>
    </thead>
    <tbody>
      <tr v-for="r in g.rows" :key="r.key">
        <td><strong>{{ r.label }}</strong><br v-if="r.desc"><span v-if="r.desc" class="setting-desc">{{ r.desc }}</span></td>
        <td><code>{{ r.key }}</code></td>
        <td>{{ r.kind }}<template v-if="r.values"><br><span class="setting-desc">{{ r.values }}</span></template></td>
        <td><code>{{ r.default }}</code></td>
        <td>{{ r.note ? "yes" : "no" }}</td>
      </tr>
    </tbody>
  </table>
</template>

<style>
.setting-desc { color: var(--vp-c-text-2); font-size: 0.9em; }
</style>
