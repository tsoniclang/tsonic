# Compiler source organization review

[Compiler guide](../README.md) / Engineering / 22 December 2026

**All 18 production files above 600 lines were split by responsibility.** The review covered the frontend and the independent JavaScript target. The split brought their largest files to 599 and 582 lines. This answers a size question. The [module contract](../../spec/current/MODULES.md#1-divide-questions-not-line-counts) also asks who makes each decision and who can mutate its state.

## Current inventory

The [JavaScript verification](../guide/verification.md) uses the same
counting rule as the original split. No production file exceeds 600 lines.

| Revision | Files | Physical lines | Largest file |
| --- | ---: | ---: | --- |
| Frontend `6d8543d72` | 206 | 41,962 | [Type formation](../../src/types/formation.ts), 598 |
| JavaScript `ef5b8df` | 46 | 5,135 | [Body emission](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/src/body.ts), 587 |

## Inventory

| Production sources | Files before → after | Lines before → after | Over 600 | Over 1,000 |
| --- | ---: | ---: | ---: | ---: |
| Frontend | 164 → 203 | 40,659 → 41,397 | 17 → 0 | 4 → 0 |
| JavaScript | 40 → 43 | 4,744 → 4,768 | 1 → 0 | 1 → 0 |
| **Total** | **204 → 246** | **45,403 → 46,165** | **18 → 0** | **5 → 0** |

Counts include physical lines, imports, comments and blanks in tracked `.ts`, `.js` and `.mjs` files under `src`, `scripts`, `compiler` and `runtime` where present. Baselines were `7321e68ab` and `dd6a383`. The reviewed code is `dc10c8428` and `8168f7c`. The before and after columns below measure the original file. The new files count toward the totals.

## Every oversized file

| Original module | Before | After | Responsibility moved out |
| --- | ---: | ---: | --- |
| [check/operations](../../src/check/operations.ts) | 1,278 | 533 | Action columns, flow and storage records, call actions and target selection |
| [checked/use](../../src/checked/use.ts) | 1,207 | 509 | Use vocabulary, field reads, selected values, call targets and interface delivery |
| [check/contexts](../../src/check/contexts.ts) | 1,188 | 581 | Body data, rewind marks, use sites and scope exits |
| [check/initialization](../../src/check/initialization.ts) | 1,175 | 500 | Flow facts and the journal for transitions, branch joins and loop feedback |
| [JS body](https://github.com/tsoniclang/tsonic-javascript/blob/26a67fee0a5214f8301a53a1660e70b194325fdc/src/body.ts) | 1,132 | 582 | Checked entry frame, call addresses and transfers, statements and protected exits |
| [check/loans](../../src/check/loans.ts) | 916 | 481 | Source requirements, carried origins and loan binding |
| [checked/operations](../../src/checked/operations.ts) | 892 | 381 | Final checks for targets, members, calls, construction and suspension |
| [types/formation](../../src/types/formation.ts) | 869 | 599 | Type rows, parameter storage and bounds |
| [binding/scopes](../../src/binding/scopes.ts) | 804 | 365 | Binding records and name resolution |
| [evaluate/constants](../../src/evaluate/constants.ts) | 759 | 558 | Facts, suspended evaluation state, cleanup steps and result delivery |
| [check/access](../../src/check/access.ts) | 750 | 453 | Grants, projections and acquisition of captured environments |
| [check/release](../../src/check/release.ts) | 725 | 415 | Storage release profiles and obligations |
| [signatures/annotations](../../src/signatures/annotations.ts) | 723 | 565 | Interpretation of type syntax |
| [syntax/tree](../../src/syntax/tree.ts) | 688 | 526 | Tree construction separated from reading |
| [evaluate/frame](../../src/evaluate/frame.ts) | 672 | 540 | Operand storage and evaluation eligibility |
| [checked/observations](../../src/checked/observations.ts) | 640 | 365 | Type, signature and origin observations |
| [model/issues](../../src/model/issues.ts) | 633 | 480 | Published diagnostics and shared span comparison |
| [check/expressions](../../src/check/expressions.ts) | 628 | 519 | Conditions and short-circuit decisions |

The [statement walker](../../src/check/statements.ts) was close to the guideline. The [argument preview](../../src/check/argument-preview.ts) now owns speculative overload inspection, preservation of the operand prefix and rewind of temporary decisions. The production inventories were updated in the [frontend exporter](../../bootstrap/sources.mjs) and [target source list](https://github.com/tsoniclang/tsonic-javascript/blob/26a67fee0a5214f8301a53a1660e70b194325fdc/scripts/target-sources.mjs).

## Dependency and ownership findings

- **Specialization.** Failure analysis could reach required evaluation, then specialization and back into failure analysis. [Witness preparation](../../src/check/witnesses.ts) now owns shared instance requests and interface linking. The evaluator no longer imports the specialization driver.
- **Control flow.** [FlowJournal](../../src/check/flow-journal.ts) records and rewinds transitions. [Initialization](../../src/check/initialization.ts) continues to decide which stored places are available. The journal and its callers operate on the same cells.
- **Checked program.** Public use methods read selected facts. Separate validation walks check consistency at publication. A target does not repeat overload selection or determine loan origins.
- **JavaScript.** [Arguments](https://github.com/tsoniclang/tsonic-javascript/blob/26a67fee0a5214f8301a53a1660e70b194325fdc/src/arguments.ts) preserves bases, selectors and pending handoffs. [Statements](https://github.com/tsoniclang/tsonic-javascript/blob/26a67fee0a5214f8301a53a1660e70b194325fdc/src/statements.ts) owns control flow, cleanup and protected returns. Both use the same per-body output state.

A static scan of local imports and re-exports found **zero runtime import cycles** in both production trees. Including type-only edges produced four mutually dependent groups in the frontend and two in the target. The largest frontend group contains 55 modules. These dependencies still matter for maintenance. The scan also found no explicit `any` types, casts, non-null assertions or default declaration modifiers in the production sources inspected.

## What the line count cannot establish

The longest routines include `walk` in statements (388 lines), `orderedAccess` (363), evaluator `execute` (362), checked finalization `finish` (309) and JavaScript `lower` (221). These deserve review when their decisions change. A split should preserve the single authority for traversal order, grants, transitions and cleanup. No file-length test or runtime abstraction was added to enforce the guideline.

The largest frontend test file has 361 lines. Four existing reference documents exceed 600 lines, including the workspace policy and detailed language contracts. The semantic-module guideline applies to production code. Those reference documents keep their existing structure.

## Evidence and open work

Both strict production builds passed. The emitted compiler admitted the combined inventory. A fresh provider check and three successive output comparisons reproduced all 224 files at the time of the split. The current build reproduces 226. See the [rebuild record](../guide/rebuild.md).

The later [frontend verification](../../spec/current/PLAN.md#frontend-verification-on-2026-12-22)
restored the test clients. The [architecture fixture](../../test/architecture/seed.test.ts)
now compares all three source roles with the actual frontend project. The
[import rules](../../test/architecture/inventory.ts) cover static imports,
including type-only references and re-exports. They confine Node file
services to the disk driver. A split within a permitted layer still needs
a human review of ownership and a new inventory entry.

[Compiler guide](../README.md) · [Module contracts](../../spec/current/MODULES.md) · [Acceptance plan](../../spec/current/PLAN.md)
