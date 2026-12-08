---
title: "Operation Lighthouse: final investigation report"
author: Northwind Analysis Unit
date: 2026-11-14
client: Harbour Board of Westmere
period: 2 to 13 November 2026
lead_analyst: Team Kestrel
rhino-pdf:
  theme: Dossier
  language: en
  subtitle: Acquisition and destabilisation targeting a fictional shipyard
  coverEyebrow: Operation
  coverHeader: |-
    Westmere Harbour Board
    Northwind Analysis Unit
  classificationText: EXERCISE · FICTIONAL DOCUMENT
  coverInfo: [client, lead_analyst, period, date]
---

# Operation Lighthouse: final investigation report

Everything in this report is invented: the shipyard, the companies, the people, the agencies and the classification marking. It is the demonstration note of the **Dossier** theme of Rhino PDF Export, to be exported with that theme as it is. It uses most of what a note can hold (callouts, diagrams, code, tables, lists, footnotes) to show how each one prints.

## Executive summary

> Brightwater Yards did not suffer a series of unrelated incidents. It is the designated target of a technological and capital acquisition, planned since at least March 2026, coordinated by a small group and carried out for the benefit of a foreign state-owned naval group, Corvane Marine.

The operation rests on three levers, used by the same people:

1. **Capital capture.** A seemingly independent investment fund takes a 20 % stake[^stake] in Brightwater Yards, gains access to the board's information rights, and steers two key decisions on the new hull coating programme.
2. **Technology capture.** The formula of the coating is copied through a doctoral student hosted in the shipyard's laboratory, then filed as a patent abroad a few weeks before the shipyard's own filing.
3. **Influence and pressure.** A think tank, a trade newsletter and a paid commentator discredit the shipyard's management, while anonymous messages pressure two engineers to leave.

> [!warning] The operation is still running
> The fund's representative still sits on the board, and a renewed offer for 49 % of the capital is on the table. The board's answer is expected on **1 December 2026**.

## Questions of the mission

### What happened?

A planned acquisition, staged over eight months, aimed at the shipyard's coating technology and at the control of its capital.

### Who benefits?

Corvane Marine, through two intermediaries registered in a third country.

### Is it still going on?

Yes. The fund's representative still sits on the board, and the patent dispute is pending.

> [!question] Open question
> Whether the shipyard's chairman was approached before March 2026 could not be established from open sources.

## Method

### Sources

Open sources only, collected between 2 and 13 November 2026:

- **Registers**: company registers of three countries, the [Westmere register of beneficial owners](https://example.org/westmere-register), court decisions.
- **Patents**: two patent databases, with the full text of both applications.
- **Press and networks**:
  - archives of the trade newsletter and of the regional press;
  - posts of the paid commentator and of the accounts that shared them;
  - the think tank's reports and its list of funders.

> [!info] What this report does not use
> No intrusion, no pretexting, no purchased data. Every finding can be checked again from the sources listed in the annex.

### Rating grid

Each finding is rated for the reliability of its source and the credibility of its content, from *A1* (confirmed) to *E5* (doubtful).

| Code | Source reliability | Code | Content credibility |
| --- | --- | --- | --- |
| A | Completely reliable | 1 | Confirmed by other sources |
| B | Usually reliable | 2 | Probably true |
| C | Fairly reliable | 3 | Possibly true |
| D | Not usually reliable | 4 | Doubtful |
| E | Unreliable | 5 | Improbable |

### Collection

Every record is kept as it was retrieved, with its date. The foreign patent application, as the patent database returns it:

```json
{
  "record": "patent application",
  "number": "XR 2026 004417",
  "filed": "2026-07-18",
  "applicant": "Talmont Holdings Ltd",
  "inventors": ["name withheld"],
  "title": "Low-friction polymer coating for steel hulls",
  "priority": null
}
```

The applicant, `Talmont Holdings Ltd`, is one of the two intermediaries of Corvane Marine (see *Actors*).

## Timeline

The three levers run in parallel from April to October.

```mermaid
gantt
  dateFormat YYYY-MM-DD
  axisFormat %b
  section Capital
  Fund and first contact :a1, 2026-03-02, 2026-03-19
  Stake negotiated and recorded :a2, 2026-04-22, 2026-05-27
  Offers to raise the stake :a3, 2026-09-16, 2026-10-15
  section Technology
  Doctoral student in the laboratory :b1, 2026-04-07, 2026-07-29
  Patent filed abroad :milestone, b2, 2026-07-18, 0d
  section Influence
  Newsletter and think tank :c1, 2026-06-03, 2026-09-10
  Anonymous messages :c2, 2026-06-15, 2026-08-05
  Campaign against the chairman :c3, 2026-10-01, 2026-10-15
```

The events one by one:

| Date | Event | Source | Rating |
| --- | --- | --- | --- |
| 2026-03-02 | The fund is registered with a share capital of 10,000 | Company register | A1 |
| 2026-03-19 | First contact between the fund and the shipyard's chairman | Press interview | B2 |
| 2026-04-07 | The doctoral student starts at the shipyard's laboratory | University website | A1 |
| 2026-04-22 | The fund signs a confidentiality agreement with the shipyard | Board minutes | A2 |
| 2026-05-08 | Agreement on a 20 % stake | Board minutes | A1 |
| 2026-05-20 | The stake is recorded by deed | Company register | A1 |
| 2026-05-27 | The fund's representative joins the board | Company register | A1 |
| 2026-06-03 | First newsletter article questioning the management | Trade newsletter | A1 |
| 2026-06-11 | The doctoral student copies the coating test results | Internal audit | B2 |
| 2026-06-15 | Anonymous message to the head of the laboratory | Complaint | B2 |
| 2026-06-24 | The think tank publishes a report on "fragile shipyards" | Think tank website | A1 |
| 2026-07-01 | The fund asks to postpone the coating patent filing | Board minutes | A1 |
| 2026-07-09 | A paid commentator repeats the report on social networks | Social networks | B3 |
| 2026-07-18 | Patent filed abroad on a similar coating formula | Patent database | A1 |
| 2026-07-29 | The doctoral student leaves the laboratory | University website | A2 |
| 2026-08-05 | Second anonymous message, to a senior engineer | Complaint | B2 |
| 2026-08-12 | The senior engineer resigns | Social networks | B2 |
| 2026-08-26 | The shipyard files its own patent application | Patent database | A1 |
| 2026-09-02 | The foreign patent is cited against the shipyard's filing | Patent database | A1 |
| 2026-09-10 | The newsletter announces a "rescue plan" by the fund | Trade newsletter | A1 |
| 2026-09-16 | The fund offers to raise its stake to 49 % | Board minutes | A1 |
| 2026-09-24 | The chairman refuses the offer | Board minutes | A1 |
| 2026-10-01 | Campaign against the chairman on social networks | Social networks | B3 |
| 2026-10-08 | Two customers suspend their orders | Customer letters | A2 |
| 2026-10-15 | The fund renews its offer, at a lower price | Board minutes | A1 |
| 2026-10-22 | The Harbour Board commissions this investigation | Commission letter | A1 |
| 2026-11-02 | Start of the investigation | Commission letter | A1 |
| 2026-11-13 | End of the investigation | This report | A1 |

## Actors

```mermaid
flowchart TB
  C[Corvane Marine] --> T[Talmont Holdings]
  C --> V[Veldra Consulting]
  T --> F[The fund]
  T --> X[Patent filed abroad]
  F -->|20 % stake| B[Brightwater Yards]
  V --> K[Think tank]
  K --> N[Trade newsletter]
  N --> P[Paid commentator]
  D[Doctoral student] -.->|test results| X
  P -.->|campaign| B
```

### Corvane Marine

State-owned naval group, the end beneficiary. Never appears directly: every step goes through an intermediary, Talmont Holdings for capital and technology, Veldra Consulting for influence.

### The fund

Registered three months before the stake, with no other investment.

#### Directors

Its two directors have worked for Corvane Marine, one of them until January 2026[^directors].

#### Financing

The 20 % stake was paid by a loan from Talmont Holdings, ==not from the fund's own capital==.

### The influence network

The think tank, the newsletter and the commentator never cite one another, but publish within days of each other and share the same figures, including a ~~12 %~~ 14 % drop in orders that appears in no public source.

> [!quote] Trade newsletter, 10 September 2026
> Only a partner with deep pockets can still save Brightwater Yards from its own management.

## Recommendations

1. **Freeze the stake increase** until the board has reviewed the fund's ownership.
2. **Contest the foreign patent**, on the ground of the copied test results.
3. **Protect the laboratory**: access logs, visitor agreements, a review of hosted researchers.
4. **Brief the customers** who suspended their orders, with the findings of this report.

> [!tip] First step
> Recommendation 1 costs nothing and can be decided at the next board meeting.

Follow-up of the measures already taken:

- [x] Board members informed of the investigation
- [x] Access logs of the laboratory switched on
- [ ] Review of the fund's ownership
- [ ] Opposition to the foreign patent filed

## Conclusion

The incidents are one operation. Its next step is the control of the shipyard's capital: the board's answer to the renewed offer is the decision that matters now.

> [!danger] Deadline
> Without an answer by 1 December 2026, the renewed offer lapses and the fund may go to court over the postponed patent filing.

<!-- pagebreak -->

## Annex: sources

| Ref. | Source | Retrieved |
| --- | --- | --- |
| S1 | Company register of Westmere, extract for Brightwater Yards | 2026-11-03 |
| S2 | Company register of the third country, Talmont Holdings and the fund | 2026-11-04 |
| S3 | Patent database, applications XR 2026 004417 and the shipyard's filing | 2026-11-05 |
| S4 | Board minutes, March to October 2026, provided by the Harbour Board | 2026-11-02 |
| S5 | Trade newsletter archive, June to October 2026 | 2026-11-06 |
| S6 | Think tank report "Fragile shipyards" and its list of funders | 2026-11-06 |

---

*Northwind Analysis Unit, 14 November 2026. Fictional document, made to demonstrate the Dossier theme.*

[^stake]: Recorded by deed on 20 May 2026, company register (S1).
[^directors]: Professional profiles and the group's annual report for 2025.
