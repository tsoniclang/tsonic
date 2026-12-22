# Tsonic • current design

**A new strict language in TypeScript syntax.** One handwritten TypeScript
frontend owns language meaning. Its product is checked source, not JavaScript,
a universal instruction language or a target representation. The first
independent backend must emit and execute JavaScript. Other targets inform
design; they are not being implemented in this phase.

This is the design for implementation review, not a report that the
compiler works. The 56 language decisions and ten interaction decisions
below are agreed directions. Further design choices and the limits of
the evidence are called out in
the [design review](REVIEW.md). There is one specification. Older documents
are not fallback behavior.

## Reading order

**Language**
- [Syntax, projects and execution](LANGUAGE.md)
- [Values, arithmetic and unions](VALUES.md)
- [Generic checking, operators, static execution and bounded shapes](GENERICS.md)
- [Ownership, access, views and closures](OWNERSHIP.md)
- [Release, errors, concurrency and suspension](RESOURCES.md)
- [External contracts and local unsafe operations](BOUNDARIES.md)

**Compiler and delivery**
- [High-level architecture](HLD.md)
- [Low-level design, by part](lld/README.md)
- [Low-level design before the redesign](LLD.md)
- [Checker decomposition and module contracts](MODULES.md)
- [Portable compiler implementation and self-hosting](SELF-HOSTING.md)
- [Checking, flow analysis and termination](CHECKER.md)
- [JavaScript project and execution contract](JAVASCRIPT.md)
- [Acceptance tests and expected observations](TESTING.md)
- [Ordered implementation plan](PLAN.md)
- [P01 implementation contracts, work order and exact acceptance cases](implementation/P01/README.md)
- [P02 syntax, source closure and signature implementation order](implementation/P02/README.md)

**Evidence and review**
- [Design study, primary references and target counterexamples](STUDY.md)
- [Decisions refined, interactions reviewed and remaining evidence](REVIEW.md)
- [Workspace policy](../../docs/architecture/workspace-agent-policy.md)

## Decision index

Each owner is the page of that name. Case IDs name required observations
in Testing, not completed tests. One example may distinguish several rules.

| # | Decision | Owner | Cases |
| ---: | --- | --- | --- |
| 1 | Classes are values by default | Ownership | B01 |
| 2 | `@reference` identity; `new` for both | Ownership | B01, A06 |
| 3 | No silent duplication or transfer of a nonimplicit owner | Ownership | B01, D02 |
| 4 | Movable, Copyable, ImplicitlyCopyable | Ownership | B01, D01 |
| 5 | Ordinary parameters borrow for reading | Ownership | D01 |
| 6 | Exclusive `mut<T>`, ordinary call notation | Ownership | D01, D04 |
| 7 | Explicit `move` into owned access | Ownership | D02, E01 |
| 8 | Callee may mutate its acquired owner | Ownership | D01 |
| 9 | `const` protects access, not against transfer | Ownership | D01 |
| 10 | Same const rule for identity | Ownership | D01 |
| 11 | No `var` | Language | A06 |
| 12 | Identity defaults to a single owner | Ownership | B01, D02 |
| 13 | Explicit `Shared<T>` ownership | Resources | E04 |
| 14 | Read-only sharing; data-owned guard | Resources | E05 |
| 15 | Borrowed result | Ownership | D03 |
| 16 | Multiple possible origins all stay valid | Ownership | D03 |
| 17 | Infer one eligible signature origin | Ownership | D03, D08 |
| 18 | Name parameter identities in origin positions | Ownership | D03, D05 |
| 19 | Exclusive borrowed result | Ownership | D03, D06 |
| 20 | Disjoint direct value fields | Ownership | D04 |
| 21 | Distinct constant fixed indices | Ownership | C04, D04 |
| 22 | Stored borrows only in lifetime-bound values | Ownership | D05 |
| 23 | Transitive inference; no view marker | Ownership | D05, D06 |
| 24 | Return views by value with valid backing | Ownership | D05 |
| 25 | Mutable views cannot duplicate permission | Ownership | D06 |
| 26 | Automatic reborrowing | Ownership | D06 |
| 27 | Restore partially moved fields on every path | Ownership | D07, E01 |
| 28 | Methods use receiver conventions | Ownership | D08 |
| 29 | `this` participates without preference | Ownership | D08 |
| 30 | Field-specific result origins | Ownership | D05 |
| 31 | Propagate storage restrictions through generics | Ownership | D05, E03 |
| 32 | Capture lifetime follows actual loans | Ownership | D09 |
| 33 | Named observable cleanup at scope exit | Resources | E01 |
| 34 | Construction failure respects exact installed fields | Resources | E02 |
| 35 | Last strong release and weak upgrade | Resources | E04 |
| 36 | Non-failing cleanup or explicit completion | Resources | E03 |
| 37 | Controlled interior mutation | Resources | E05 |
| 38 | No same-owner lock reentry | Resources | E05 |
| 39 | Transfer versus shared thread access | Resources | E06 |
| 40 | No live loans or guards across suspension | Resources | E07 |
| 41 | Exact literal selection, fixed defaults | Values | B02, B04 |
| 42 | Explicit established numeric conversion | Values | B02, B04 |
| 43 | Wrapping and checked fixed-width arithmetic | Values | B03 |
| 44 | Closed alternatives, one absence | Values | B05 |
| 45 | Exact and wildcard type patterns | Values | B05 |
| 46 | Explicit nominal conformance; static bounds and [interface values](GENERICS.md#interface-values) | Generics | B06, F01, F04 |
| 47 | Declared intersection bounds | Generics | B06 |
| 48 | Fixed-arity higher-kinded parameters | Generics | C01, C02 |
| 49 | Static slots on participating operands | Generics | B08, C03 |
| 50 | Unique best call, no order tie-break | Generics | B07, B08 |
| 51 | Explicit compile-time parameters | Generics | C03, C05 |
| 52 | Specialization is not execution | Generics | C05, C06 |
| 53 | Static dimensions and bounded indices | Generics | C03, C04 |
| 54 | Deterministic, finite required computation | Generics | C06, C07 |
| 55 | Imports bind, no module startup | Language | A03, A04, F03 |
| 56 | Typed external boundaries and local `unsafe` | Boundaries | E08, E09 |

## Interaction decisions

| Topic | Required behavior | Owner | Cases |
| --- | --- | --- | --- |
| 1 | Invariant writable storage; borrow a proven active payload as a protected projection | Ownership | D01, D06, F04 |
| 2 | No direct or indirect whole-receiver destruction or replacement during drop | Resources | E03 |
| 3 | Rank on independently proved types; reject self-dependent selection | Generics, Checker | B07 |
| 4 | Invoke a callable value using its checked signature and environment | LLD | D09, F01, F04 |
| 5 | Match normalized root alternatives, not distributed generic arguments | Values | B05, C02 |
| 6 | Fix ordinary selections at definition; fulfill dependent requirements at specialization | Generics | B06, B07, C02 |
| 7 | Closed constant forms; explicit requests for arbitrary compile-time computation | Generics | B03, C04, C06, D04 |
| 8 | No escaping error or suspension in drop; no general termination proof | Resources | E03, C07 |
| 9 | Portable implementation from the first module, then retire the seed after reproducible self-build | Self-hosting | G02, G04, G05 |
| 10 | Portable module resolution; no observable startup through foreign dependencies | Language, Boundaries | A03, A05, F03, F05 |

Cross-cutting commitments: canonical prelude binding and case rules (A02,
A06), original syntax with contextual facts (A01, C02, F01), pure core
(A05), effect order (B09, D10), template consumers (C08), real source-only
acceptance before independent execution (F02–F05), modularity and efficient
self-hosting from the first implementation change (G01–G06).
Use the rule pages for meaning, not this index or an example's incidental
spelling. A discrepancy is a design defect to resolve before implementation,
not permission for two interpretations.
