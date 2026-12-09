---
title: Linked notes
author: Northwind Analysis Unit
rhino-pdf:
  theme: Report
  showCover: false
  showToc: true
  tocTitle: Contents
  internalLinks: appendix
---

# Linked notes

A vault note links to other notes, and a reader of the PDF has no vault to open them in. **Links to other notes** (`internalLinks`) chooses what the PDF does with a link to a note that is not in it:

- `text`, the default: the link prints as its text;
- `appendix`, as in this note: each linked note is added at the end of the PDF, and the link leads to it.

## The case

The shipment was ordered by [[Clara Voss]] for [[Harbour Logistics Ltd]], and countersigned by [[Tomas Brandt]] two days later. Each name above leads to its appendix; so do [[Tomas Brandt#Role|the role of Tomas Brandt]], a heading of his note, and the people's notes linked from the company's.

A link to a heading of this note stays inside it: back to [[#The case]], or on to [[#How the appendices are made]].

## How the appendices are made

- The notes are sorted by folder, then by title. The folder's name is printed above each title.
- Each appendix starts a page, with the note's properties in a table first. Identifiers (`id`, keys ending in `_id`) are left out, and so are the keys of **Properties left out of appendices** in the theme.
- A note linked only from an appendix is added too, each note once. The contents list the appendices, not their headings.

A link to a note that does not exist, such as [[Unknown informant]], prints as text either way.
