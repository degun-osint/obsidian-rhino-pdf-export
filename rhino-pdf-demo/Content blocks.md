---
title: "Operation Lighthouse: method and findings"
author: Northwind Analysis Unit
date: 2026-11-14
rhino-pdf:
  theme: Dossier
  language: en
  showCover: false
  showToc: false
  numberHeadings: false
  classificationText: EXERCISE · FICTIONAL DOCUMENT
---

# Operation Lighthouse: method and findings

Everything in this note is invented. It shows the content blocks of Rhino PDF Export: callouts of the types `lead`, `memo`, `kv`, `cols`, `cards` and `severity`, laid out as blocks in the PDF and left as ordinary callouts in Obsidian. Export it with the **Dossier** theme, or any other: the blocks take the theme's colors.

## Summary

> [!lead]
> **Brightwater Yards did not suffer a series of unrelated incidents.** It is the designated target of a technological and capital acquisition, planned since at least March 2026 and carried out for the benefit of a foreign state-owned naval group, Corvane Marine.

> [!cols|2] Confidence level
> - **High** : Coordinated conduct and state attribution: contracts, registries, four chat logs between the actors, DNS infrastructure tied to a government domain, patent filing.
> - **Moderate** : Named attribution of the threatening email, likely through the infrastructure, and its link with the disappearance of the engineer's cousin.

## Method

### Sources used

> [!kv]
> - **Client files** : **Documents handed over by Brightwater Yards**: mission brief, statement of the doctoral researcher, threatening email of 13 June 2026 with full headers.
> - **Open sources** : **Classic open sources**: company registries of three countries, filed accounts, the websites of the entities involved, social networks, archived pages and podcasts.
> - **Social network** : **The Corvane staff network**: profiles of the seven main actors and an open letter, deleted since, from the researcher to her father.
> - **Technical** : **Technical sources**: SMTP headers, tracking pixel, DNS and WHOIS records of four domains, the public documentation of the state network, an unlisted directory of the Corvane website.
> - **Leaks** : **Data leaks** (use allowed by the engagement order): a messaging service reachable with credentials found in the open, holding four chat logs and five contract documents.
> - **Publications** : **Publications of the Harbour Institute**: a 38-page report published on 14 March, two notes on the naval supply chain (20 July and 18 August).

> [!memo]
> No intrusive action (brute force, exploitation of a vulnerability) was taken. The credentials of the messaging service and the Corvane documents were obtained from open sources.

### Grading scale

> [!cards|3]
> - **E** *Established* Fact backed by a primary source (deed, header, transaction, the actors' own conversation) and corroborated by at least one other source.
> - **P** *Probable* Several converging clues, without direct proof.
> - **H** *Hypothesis* Analytical inference from a single clue or from a coherent timeline. Flagged as such.

> [!kv|3] Source codes used in the tables
> - `JC` chat Jansen–Carel
> - `CK` chat Carel–Kemp
> - `CZ` chat Carel–Zhou
> - `ZC` chat Zhou–Chen–Carel
> - `HMC` Corvane contract documents
> - `REG` registries and deeds
> - `HI` Harbour Institute site and publications
> - `LNN` Lantern News Network
> - `QN` the Corvane staff network
> - `SEP` Sepal blockchain
> - `DNS` WHOIS and DNS
> - `MAIL` email headers
> - `CL` client statement
> - `AV` AquaVentis website
> - `X` X and Mastodon
> - `IPO` state intellectual property office

## Vulnerabilities ranked by severity

> [!severity|critical] 01
> **Capital.** A 20 % stake opened to an investor that was not vetted enough, with no enforceable change-of-control clause (pre-emption, approval) to prevent the sale to Blue Current Europe. No foreign investment screening was triggered, although the company belongs to the defence industrial base.

> [!severity|critical] 02
> **People and science.** Dependence on a single foreign doctoral researcher, sole holder of the critical formula, exposed to pressure from her country of origin (family on site), with no warning sign detected and no compartmentalisation of know-how.

> [!severity|critical] 03
> **Intellectual property.** Concentrated strategic knowledge, late patent filing, no dated proof of prior art to contest the foreign filing.

> [!severity|high] 04
> **Compliance.** A banned substance introduced in the R&D chain went unnoticed; the compliance check came too late (at the patent stage), offering a reputational and legal angle of attack.

> [!severity|high] 05
> **Information.** Weak watch over open-source exposure (site, job offers, partnership announcements) and no ability to qualify and counter a coordinated smear campaign quickly.

> [!severity|moderate] 06
> **Academic partnerships.** Research agreements with two universities exploited as an approach channel, with no control over the researcher's access and no clause on intellectual property and confidentiality.

## Recommendations

> [!kv] Priority 1: immediate *0–72 h*
> - **Protect the people** : Place the engineer and his family under a security protocol; hand all the threats (email, pixel, the cousin's disappearance) to the services.
> - **Protected witness** : Treat the doctoral researcher as a protected witness: take her statement and keep her safe before her thesis defence (around 15 September); she is the key to the theft of the formula and at risk of exfiltration.
> - **Secure the IP** : Seal the prior-art file (lab notebooks, timestamps, internal emails, versions of the compliant formula, invention mission order); file the compliant formula, then prepare the claim against the foreign patent.
> - **Go to court** : Refer to the prosecutor (harm to the fundamental interests of the nation, theft of secrets, extortion, threats).

> [!kv] Priority 2: short term *1–3 months*
> - **Freeze and audit the capital** : Contest the sale (no prior information, approval clause), map the AquaVentis and Blue Current chain and the other holdings of the network.
> - **Compartmentalise know-how** : Need to know, split strategic formulas, control the access of doctoral researchers and contractors.
> - **Reduce the open-source exposure** : Review the site, job offers and partnership announcements against the mosaic effect; formalise the reasonable measures that protect trade secrets.
