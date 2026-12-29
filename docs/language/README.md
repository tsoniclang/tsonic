# Tsonic: current design

Tsonic is a strict language in the syntax of TypeScript. One frontend decides what a program means. Its result is a checked program: closed functions with typed operations, in which every selection, conversion, copy, move and release is explicit. A backend turns this program into code for one target and decides nothing about the language. The target repositories are `tsonic-js` for JavaScript, `tsonic-mojo` for Mojo, `tsonic-csharp` for C# and `tsonic-rust` for Rust.

## One place for each statement

These pages are the only specification of the language and the only design of what all targets share. They change with every change of the language or the compiler: first the page, then the code, in the same pull request.

| What | Where | Must not |
| --- | --- | --- |
| rules of the language, shared design | here | |
| what only one target decides: forms of values, output, reading its libraries | `compilers/<target>/design` for the target | repeat a rule from here. It refers to it. |
| what one of our libraries offers | the repository of the library | |
| explanation with examples, for users | the [handbook](../handbook/README.md), the [guides](../README.md) and the website | state a rule that is not here |

A statement stands on one page, and other pages refer to it. If two pages differ, the page that owns the subject is right and the other one is corrected.

## Language

- [Syntax, projects and execution](LANGUAGE.md)
- [Values, arithmetic and unions](VALUES.md)
- [Generic checking, operators, static execution and bounded shapes](GENERICS.md)
- [Ownership, access, views and closures](OWNERSHIP.md)
- [Release, errors, concurrency and suspension](RESOURCES.md)
- [Functions on a device](GPU.md)
- [External contracts and local unsafe operations](BOUNDARIES.md)

## Compiler

- [High-level design](../../compilers/shared/design/HLD.md)
- [Low-level design, by part](../../compilers/shared/design/legacy/lld/README.md)
- Target access covers [attributes](../../compilers/shared/design/legacy/lld/target-access/27-attributes.md), [one index](../../compilers/shared/design/legacy/lld/target-access/28-access.md), [vectors](../../compilers/shared/design/legacy/lld/target-access/29-simd.md) and [storage and addresses](../../compilers/shared/design/legacy/lld/target-access/30-memory.md).

## Evidence

- [Required observations](../../tests/TESTING.md) for the decisions below
- [Design study](../architecture/portability-study.md): experiments with Rust, .NET, Mojo and Node, before the first implementation
- [Workspace policy](../architecture/workspace-agent-policy.md)

## Decision index

Each owner is the page of that name. The case IDs name rows of [Required observations](../../tests/TESTING.md).

| # | Decision | Owner | Cases |
| ---: | --- | --- | --- |
| 1 | Classes are values by default | Ownership | B01 |
| 2 | `@reference` identity; `new` for both | Ownership | B01, A06 |
| 3 | No silent duplication or transfer of a nonimplicit owner | Ownership | B01, D02 |
| 4 | Moves, Clone, Copy | Ownership | B01, D01 |
| 5 | Ordinary parameters borrow for reading | Ownership | D01 |
| 6 | Exclusive `mut<T>`, ordinary call notation | Ownership | D01, D04 |
| 7 | Explicit `move` into owned access | Ownership | D02, E01 |
| 8 | Callee may mutate its acquired owner | Ownership | D01 |
| 9 | `const` protects access, not against transfer | Ownership | D01 |
| 10 | Same const rule for identity | Ownership | D01 |
| 11 | No `var` | Language | A06 |
| 12 | Identity defaults to a single owner | Ownership | B01, D02 |
| 13 | Explicit `Rc<T>` and `Arc<T>` ownership | Resources | E04 |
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
| 40 | Prove each live loan across suspension and exclude guards | Resources | E07 |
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
| 57 | Device instances and captures | GPU | G01 |
| 58 | Functions fixed at a kernel call | GPU | G02 |
| 59 | Plain storage, independent copy permissions | GPU | G03 |
| 60 | Device errors reported at a wait | GPU | G04 |
| 61 | Group synchronization | GPU | G05 |
| 62 | Two 16-bit floating-point types | Values | G06 |

## Interaction decisions

| Topic | Required behavior | Owner | Cases |
| --- | --- | --- | --- |
| 1 | Invariant writable storage; borrow a proven active payload as a protected projection | Ownership | D01, D06, F04 |
| 2 | No direct or indirect whole-receiver destruction or replacement during drop | Resources | E03 |
| 3 | Rank on independently proved types; reject self-dependent selection | Generics | B07 |
| 4 | Invoke a callable value using its checked signature and environment | Ownership | D09, F01, F04 |
| 5 | Match normalized root alternatives, not distributed generic arguments | Values | B05, C02 |
| 6 | Fix ordinary selections at definition; fulfill dependent requirements at specialization | Generics | B06, B07, C02 |
| 7 | Closed constant forms; explicit requests for arbitrary compile-time computation | Generics | B03, C04, C06, D04 |
| 8 | No escaping error or suspension in drop; no general termination proof | Resources | E03, C07 |
| 9 | The compiler is written in its own language and compiles itself reproducibly | [Self build](../../compilers/shared/design/legacy/lld/10-self-build.md) | |
| 10 | Portable module resolution; no observable startup through native files | Language, Boundaries | A03, A05, F03, F05 |

Use the rule pages for meaning, not this index or an example's incidental
spelling. A discrepancy is a design defect to resolve before implementation,
not permission for two interpretations.
