# Content blocks

<Badge type="tip" text="since 1.6" />

Six callout types are laid out as blocks in the PDF: an opening paragraph, a tinted box, label and text rows, columns, cards, and severity rows. In Obsidian they stay ordinary callouts, so the note still reads well there. The blocks take the colors of the theme.

<div class="pages">

![Lead, columns and key-value rows](/pages/blocks-kv.webp)
![Cards and a grid of codes](/pages/blocks-cards.webp)
![Severity rows](/pages/blocks-severity.webp)

</div>

## Syntax

````markdown
> [!lead]
> **The opening sentence of the report.** The rest of the paragraph.

> [!memo]
> A remark set apart in a tinted box.

> [!kv] Priority 1: immediate *0–72 h*
> - **Protect the people** : Place the engineer under a security protocol.
> - **Go to court** : Refer to the prosecutor.

> [!kv|3] Source codes
> - `JC` chat Jansen–Carel
> - `CK` chat Carel–Kemp
> - `REG` registries and deeds

> [!cols|2] Confidence level
> - **High** : Coordinated conduct and state attribution.
> - **Moderate** : Named attribution of the email.

> [!cards|3]
> - **E** *Established* Fact backed by a primary source.
> - **P** *Probable* Several converging clues.
> - **H** *Hypothesis* Inference from a single clue.

> [!severity|critical] 01
> **Capital.** A stake opened to an investor that was not vetted.
````

## The six blocks

**lead**: an opening paragraph, larger, with a bar in the accent color.

**memo**: a remark in a box tinted with the accent color.

**kv**: one row per list item. The first bold of the item is its label, or its first inline code, shown as a chip; the colon after the label is dropped. `kv|2` to `kv|4` put two to four pairs on a row, which suits short codes: there, a code label sits on a cell tinted with the surface color, as tall as its row. An item without a label keeps all its text.

**cols**: one column per item, its bold printed above it as the column's label.

**cards**: one card per item, the bold as a large mark, the italic as its label, the rest as its text. The cards take the primary color, the primary lightened, and the accent, in turn. A theme can give them three colors of its own instead: **Card colors** in the **Blocks** settings (`cardColors: custom`, then `cardColor1` to `cardColor3`). Minimal does, its grey palette would give three grey cards.

**severity**: one callout per row. The word after `|` is the level, printed as typed. `critical`, `high`, `moderate` and `low` take the colors of the **Blocks** settings (`severityCritical`, `severityHigh`, `severityModerate`, `severityLow`); so do their French forms (`critique`, `élevée`, `haute`, `modérée`, `moyenne`, `faible`) and a few others. Any other word takes the accent color. The callout's title is the number of the row.

For `cols` and `cards`, the number after `|` (1 to 4) sets how many go on a row; without it, the items of the list share one row, four at most.

## Titles

A title typed after the type becomes the title of the group, in small capitals over a rule; *italics* in it are printed in the muted color. Without one, no title is printed (Obsidian's default title, the type's name, is dropped).

## Page breaks

A row of key-value pairs, a row of cards or columns, and a severity row stay whole on their page, unless a row is taller than a page. A lead or a memo breaks like a paragraph. A group title is never left alone at the bottom of a page.

## Reserved names

These six callout types belong to the plugin. A note that already used one of them as a callout of its own, styled by Callout Manager or a snippet, prints it as a block.
