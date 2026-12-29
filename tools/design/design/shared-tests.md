# Shared structure assertions covered by the design checker

Paths below are under `compilers/shared/test/architecture` at `2284f53598`.
Run `npm run test:design` after building shared. [The paired probes](../test/structure.test.mjs)
use the same paths and mistakes as the original assertions. Keep the existing tests until
the design tree, dependency rows and restrictions they rely on have landed.

## File coverage

`seed.test.ts:193–219` compares the written chapter paths with the source inventory.
`modules.ts:159–163` exercises both directions. Rule 2 accepts a matching
`core/storage/slot.ts`, rejects its missing design, and rejects an extra
`core/storage/unlisted.ts` in the design. In a tree each path has one file.
The separate comparison with the build inventory at `seed.test.ts:220–224` must stay.
Rule 2 has no knowledge of bootstrap roots, planned chapters or test ownership.

## Module references

`structure.test.ts:41–45` probes a type import, a re-export, a literal dynamic
import and import-like text inside a string. The rule 8 probe first permits every
edge, then crosses a folder boundary with the same forms. It reports exactly
the three real paths. This covers the compiler dependency probe. Keep the
test-input reader in `rules.ts:201`, which also interprets URLs and test paths.

## Dependency directions

The type-only denial in `structure.test.ts:47–48`, the folder denials in
`seed.test.ts:331–361` and the same-layer restriction at `modules.ts:151–154,165`
can move to rule 8 once each corresponding row is present. The probes grant
and then remove each of these edges.

- `syntax/a.ts` to `types/b.ts`
- `syntax/tree` to `names/resolution`
- `names/resolution` to `types/formation`
- `types/formation` to `program/rows`
- `core/bodies` to `project`
- `typing/calls` to `typing/choices`

Keep the checks for application roots, installed modules, external packages,
runtime and type cycles, and inventories of files at the same layer.
In particular, `structure.test.ts:232` orders individual files even within
`signatures/types`. A folder table permits imports inside a folder.

## A private module

`modules.ts:155–156,164` rejects access from `typing/choices/operands.ts`
to `typing/calls/candidates.ts`. Rule 9 with `onlyFor: typing/calls` accepts
an alias of `only` in `typing/calls/application.ts` and rejects it in
`typing/choices/operands.ts`. [Additional probes](../test/policy.test.mjs)
follow aliases, named and star re-exports, and references from writers.
This replaces the assertion for an annotated export. Retain the blanket
private-file check until all exports, including future ones, are covered.

## Independent guarantees

Keep `seed.test.ts:363–382`. It permits type-only references to `Verified`
while limiting imports of its constructor. Restricting the entire class
would reject legal type uses. Keep the checks for reached operations,
access to target facts, folder and function size, ownership of vocabulary,
unique labels, dependency cycles, static loading, public package exports
and bootstrap composition. None of the ten rules implies those properties.

[The shared integration test](../test/shared.test.mjs) separately generates a
fresh design outside the source tree, checks it with Tsonic and the comparison,
then introduces ten errors in memory. It prints the location and reason for
each. It also generates and compares the four writer trees. Writer compilation
requires the corresponding shared contracts.
