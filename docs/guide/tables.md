# Tables across pages

Nothing to set: every theme lays out long and wide tables this way.

- A table cut by a page repeats its header row at the top of each page it continues on.
- Column widths are measured once, on the whole table, and kept on every page.
- A row stays whole on its page, unless it is taller than what a page holds under the header row: then it is split across pages, and each of its cells fills its column down to the bottom of every page. A cell that calls a note printed at the bottom of the page (**Footnotes**) waits instead until the cells before it are finished, then runs on with its notes.
- A table header, or a heading right before a table, is never left alone at the bottom of a page.

<div class="pages">

![A long table continued, its header repeated](/pages/tables-continued.webp)
![A table wider than the page, fitted](/pages/tables-wide.webp)

</div>

## Tables wider than the page

A table wider than the page is fitted to it, in steps, each one taken only if the previous one is not enough:

1. long links and inline code may break anywhere;
2. the text of the table shrinks, down to 70 %;
3. any word may break.

## Exceptions

- A row that fits on a page alone, but not under the header, and holds an image or a drawing too tall to go under it, takes that page without the header. As the first row of its table, it prints without one, and the header starts on the next page.
- Tables with merged cells (`colspan`, `rowspan`, written in HTML) keep their header, but their column widths may change from page to page.
