---
title: Language and hyphenation
author: Northwind Analysis Unit
rhino-pdf:
  theme: Academic
  showCover: false
  showToc: false
  numberHeadings: false
  pageSize: A5
  language: fr
  hyphenation: auto
---

# Language and hyphenation

This note is in French, on A5 pages, with justified text: long words have to break at the end of a line, or the spaces stretch. Its frontmatter says so:

```yaml
rhino-pdf:
  language: fr
  hyphenation: auto
```

`language` is a language tag (`en`, `fr`, `de-CH`, `pt-BR`…): it becomes the language of the PDF, and words break by the rules of that language. `hyphenation: auto` turns breaking on; `off`, the default, never breaks a word. Headings, table headers, code, links, diagrams, the cover, the contents, the header and the footer are never hyphenated.

Hyphenation uses the dictionary of the system. It is checked on macOS; without a dictionary for the language, nothing is hyphenated and the PDF is otherwise the same. Set `hyphenation: off` and export again to compare the right edge of the text.

## Le chantier de Brightwater

L'enquête a établi que la prise de participation du fonds d'investissement s'inscrivait dans une opération coordonnée, préparée de longue date et conduite au bénéfice d'un groupe naval étranger. Les administrateurs indépendants n'ont pas été informés des engagements contractuels souscrits par le représentant du fonds, ni des conditions particulières attachées à la convention de confidentialité signée en avril.

La reconstitution chronologique repose sur des documents datés et recoupés : délibérations du conseil d'administration, extraits des registres du commerce, dépôts de brevets et publications de la lettre professionnelle. Chaque pièce a été cotée selon la fiabilité de sa source et la crédibilité de son contenu, conformément à la grille présentée dans le rapport principal.

## Les recommandations

Les recommandations s'articulent autour de trois priorités : la protection immédiate des personnes exposées, la sécurisation de la propriété intellectuelle du revêtement de coque et la contestation juridictionnelle de la cession. Leur mise en œuvre suppose une coordination étroite entre la direction juridique, la direction scientifique et les services compétents de l'État.

L'internationalisation progressive des chaînes d'approvisionnement navales rend indispensable une vigilance particulière à l'égard des investisseurs minoritaires, dont les droits d'information peuvent constituer, dans certaines configurations, un accès privilégié aux informations stratégiques de l'entreprise.

## In a merged export

When a folder is exported as one PDF, each note keeps its own language and hyphenation: an English note and a French note can follow each other, each one broken by its own rules.
