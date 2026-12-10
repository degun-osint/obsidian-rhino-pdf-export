<script setup lang="ts">
import { ref, computed } from "vue";
import { withBase } from "vitepress";

// The plugin's sample document, exported with each built-in theme:
// first page, the summary, the content blocks.
const themes = [
  { id: "dossier", name: "Dossier", note: "Band cover, contents with dot leaders, big list numbers, Archivo over Spectral, section name and page count in the footer." },
  { id: "report", name: "Report", note: "Classic cover, Inter throughout, blue headings, a ruled header and the page count in the footer." },
  { id: "academic", name: "Academic", note: "Quiet title page, Spectral, contents with dot leaders, the page number centered." },
  { id: "memo", name: "Memo", note: "No cover: title and date in the header, uppercase headings, straight to the point." },
  { id: "minimal", name: "Minimal", note: "Georgia, no cover, no header: the look of the first versions, kept as it was." },
];
const current = ref(themes[0].id);
const active = computed(() => themes.find((t) => t.id === current.value)!);
const pages = [1, 2, 3];
</script>

<template>
  <div class="rh-gallery">
    <div class="rh-gallery-tabs" role="tablist" aria-label="Built-in themes">
      <button
        v-for="t in themes"
        :key="t.id"
        role="tab"
        :aria-selected="t.id === current"
        :class="{ active: t.id === current }"
        @click="current = t.id"
      >{{ t.name }}</button>
    </div>
    <div class="rh-gallery-pages">
      <img
        v-for="n in pages"
        :key="active.id + n"
        :src="withBase(`/home/theme-${active.id}-${n}.webp`)"
        :alt="`${active.name} theme, page ${n} of the sample document`"
        width="496"
        height="702"
        loading="lazy"
      />
    </div>
    <p class="rh-gallery-note"><strong>{{ active.name }}.</strong> {{ active.note }}</p>
  </div>
</template>
