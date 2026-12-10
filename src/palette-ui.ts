/**
 * Generate colors (2.1): a main color, typed or read from an image of the
 * vault (the theme's logo first), and the two palettes it gives. Shared by the
 * theme editor (applied to the draft, one Undo step) and a theme's settings
 * page (applied to the stored theme after a confirmation: no Undo there).
 */
import { AbstractInputSuggest, App, Modal, Setting, TFile } from "obsidian";
import { generatePalette, imageColors, isDarkPage, parseHex, type Harmony, type Palette } from "./palette";
import type { PdfTheme } from "./types";

const MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml",
};
const IMAGE_EXTENSIONS = Object.keys(MIME);
/** An image is read at this size at most: enough for its main colors. */
const SAMPLE_SIZE = 64;
const MAX_SUGGESTIONS = 20;

const HARMONIES: readonly { harmony: Harmony; name: string; desc: string }[] = [
  { harmony: "mono", name: "Monochrome", desc: "One hue: the accent is a lighter or darker shade of the main color." },
  { harmony: "complementary", name: "Complementary", desc: "The accent from the opposite side of the color wheel." },
];

/** The swatches of a palette, in the order of the strip. */
const STRIP: readonly (readonly [keyof Palette, string])[] = [
  ["primaryColor", "Primary"], ["accentColor", "Accent"], ["textColor", "Text"], ["mutedColor", "Muted text"],
  ["runningColor", "Header and footer"], ["surfaceColor", "Surface"], ["ruleColor", "Rules"],
  ["cardColor2", "Second card"], ["severityCritical", "Critical"], ["severityHigh", "High"],
  ["severityModerate", "Moderate"], ["severityLow", "Low"],
];

/**
 * The main colors of a vault image, or null when it cannot be read. Drawn
 * small on a canvas never attached to the page: an SVG is never inserted as
 * markup into Obsidian's window.
 */
export async function readImageColors(app: App, path: string): Promise<string[] | null> {
  const file = app.vault.getFileByPath(path.trim());
  const mime = file ? MIME[file.extension.toLowerCase()] : undefined;
  if (!file || !mime) return null;
  try {
    const uri = `data:${mime};base64,${Buffer.from(await app.vault.readBinary(file)).toString("base64")}`;
    const img = createEl("img");
    img.src = uri;
    await img.decode();
    const w = img.naturalWidth || SAMPLE_SIZE;
    const h = img.naturalHeight || SAMPLE_SIZE;
    const scale = Math.min(1, SAMPLE_SIZE / Math.max(w, h));
    const canvas = createEl("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return imageColors(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
  } catch {
    return null;
  }
}

/** Autocomplete a vault path against the image files present. */
class ImageFileSuggest extends AbstractInputSuggest<TFile> {
  constructor(app: App, private input: HTMLInputElement) {
    super(app, input);
  }

  protected getSuggestions(query: string): TFile[] {
    const q = query.toLowerCase();
    return this.app.vault
      .getFiles()
      .filter((f) => IMAGE_EXTENSIONS.includes(f.extension.toLowerCase()) && f.path.toLowerCase().includes(q))
      .sort((a, b) => a.path.localeCompare(b.path))
      .slice(0, MAX_SUGGESTIONS);
  }

  renderSuggestion(file: TFile, el: HTMLElement): void {
    el.createDiv({ text: file.name });
    const parent = file.parent?.path;
    if (parent) el.createDiv({ text: parent, cls: "rhino-suggest-path" });
  }

  selectSuggestion(file: TFile): void {
    this.setValue(file.path);
    this.input.dispatchEvent(new Event("input"));
    this.close();
  }
}

export class PaletteModal extends Modal {
  private seed: string;
  private imagePath: string;
  private proposalsEl!: HTMLElement;
  private swatchesEl!: HTMLElement;
  private setSeedPicker: (hex: string) => void = () => {};

  /** `apply` returns false when the palette was not applied (a refused confirmation): the dialog stays. */
  constructor(app: App, private theme: Readonly<PdfTheme>, private apply: (colors: Palette) => boolean | Promise<boolean>) {
    super(app);
    const primary = parseHex(theme.primaryColor);
    this.seed = primary ? toHex6(theme.primaryColor) : "#333333";
    this.imagePath = theme.logoPath;
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle("Generate colors");
    this.modalEl.addClass("rhino-palette-modal");
    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: "A main color, typed or read from an image, gives two palettes. Applying one sets the primary, accent, text, surface, rule, link, header and footer, cover background, card and severity colors. The page background, watermark and classification colors are kept.",
    });
    if (isDarkPage(this.theme.pageBackground)) {
      contentEl.createEl("p", {
        cls: "rhino-palette-warning",
        text: "This theme has a dark page background. The palettes are made for light pages: text would be hard to read.",
      });
    }

    new Setting(contentEl).setName("Main color").addColorPicker((c) => {
      c.setValue(this.seed).onChange((v) => {
        this.seed = v;
        this.drawProposals();
      });
      this.setSeedPicker = (hex) => {
        c.setValue(hex);
      };
    });

    const image = new Setting(contentEl)
      .setName("From an image")
      .setDesc("Its main colors, greys left out. Click one to use it as the main color.");
    image.addText((t) => {
      t.setPlaceholder("assets/logo.png").setValue(this.imagePath).onChange((v) => {
        this.imagePath = v;
      });
      new ImageFileSuggest(this.app, t.inputEl);
    });
    image.addButton((b) => b.setButtonText("Read").onClick(() => void this.readImage()));
    this.swatchesEl = contentEl.createDiv({ cls: "rhino-palette-swatches" });

    this.proposalsEl = contentEl.createDiv({ cls: "rhino-palette-proposals" });
    this.drawProposals();
    if (this.imagePath) void this.readImage();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private async readImage(): Promise<void> {
    const el = this.swatchesEl;
    el.empty();
    if (!this.imagePath.trim()) return;
    el.createSpan({ cls: "setting-item-description", text: "Reading…" });
    const colors = await readImageColors(this.app, this.imagePath);
    el.empty();
    if (colors === null) {
      el.createSpan({ cls: "rhino-palette-warning", text: "This image cannot be read: no such file in the vault, or not an image." });
      return;
    }
    if (colors.length === 0) {
      el.createSpan({ cls: "rhino-palette-warning", text: "No color in this image: only greys, black or white. Pick the main color by hand." });
      return;
    }
    for (const hex of colors) {
      const swatch = el.createEl("button", { cls: "rhino-palette-pick", attr: { "aria-label": hex, title: hex } });
      swatch.setCssProps({ "--rhino-swatch": hex });
      swatch.addEventListener("click", () => {
        this.seed = hex;
        this.setSeedPicker(hex);
        this.drawProposals();
      });
    }
  }

  private drawProposals(): void {
    const el = this.proposalsEl;
    el.empty();
    const input = {
      seed: this.seed,
      pageBackground: this.theme.pageBackground,
      severities: {
        severityCritical: this.theme.severityCritical,
        severityHigh: this.theme.severityHigh,
        severityModerate: this.theme.severityModerate,
        severityLow: this.theme.severityLow,
      },
    };
    for (const { harmony, name, desc } of HARMONIES) {
      const box = el.createDiv({ cls: "rhino-palette-proposal" });
      const head = box.createDiv({ cls: "rhino-palette-head" });
      head.createDiv({ cls: "rhino-palette-name", text: name });
      head.createDiv({ cls: "setting-item-description", text: desc });
      const result = generatePalette(input, harmony);
      if (!result) {
        box.createDiv({ cls: "setting-item-description", text: "A grey has no complementary color: pick a main color with a hue." });
        continue;
      }
      const strip = box.createDiv({ cls: "rhino-palette-strip" });
      for (const [key, label] of STRIP) {
        const s = strip.createDiv({ cls: "rhino-palette-swatch", attr: { title: `${label} ${result.colors[key]}`, "aria-label": label } });
        s.setCssProps({ "--rhino-swatch": result.colors[key] });
      }
      this.sample(box, result.colors);
      const foot = box.createDiv({ cls: "rhino-palette-foot" });
      if (result.darkened) {
        foot.createSpan({
          cls: "setting-item-description",
          text: `The main color is darkened to ${result.colors.primaryColor}: white text is printed on the primary, and the primary on the page.`,
        });
      }
      const button = foot.createEl("button", { cls: "mod-cta", text: "Apply" });
      button.addEventListener("click", () => {
        void (async () => {
          if (await this.apply(result.colors)) this.close();
        })();
      });
    }
  }

  /** A few lines as the PDF would print them. */
  private sample(parent: HTMLElement, c: Palette): void {
    const page = parent.createDiv({ cls: "rhino-palette-sample" });
    page.setCssProps({
      "--rhino-s-page": this.theme.pageBackground,
      "--rhino-s-text": c.textColor,
      "--rhino-s-primary": c.primaryColor,
      "--rhino-s-accent": c.accentColor,
      "--rhino-s-muted": c.mutedColor,
      "--rhino-s-link": c.linkColor,
      "--rhino-s-surface": c.surfaceColor,
    });
    page.createDiv({ cls: "rhino-palette-sample-heading", text: "Findings" });
    const p = page.createDiv({ text: "Body text, " });
    p.createSpan({ cls: "rhino-palette-sample-link", text: "a link" });
    p.appendText(" and ");
    p.createSpan({ cls: "rhino-palette-sample-muted", text: "a note in muted text." });
    page.createDiv({ cls: "rhino-palette-sample-callout", text: "A callout on the surface color." });
    const row = page.createDiv({ cls: "rhino-palette-sample-row" });
    row.createSpan({ cls: "rhino-palette-sample-chip", text: "Table header" }).setCssProps({ "--rhino-swatch": c.primaryColor });
    for (const [key, label] of [["severityCritical", "Critical"], ["severityHigh", "High"], ["severityModerate", "Moderate"], ["severityLow", "Low"]] as const) {
      row.createSpan({ cls: "rhino-palette-sample-chip", text: label }).setCssProps({ "--rhino-swatch": c[key] });
    }
  }
}

/** The color picker wants #rrggbb. */
function toHex6(value: string): string {
  const rgb = parseHex(value);
  if (!rgb) return "#333333";
  return "#" + rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
}
