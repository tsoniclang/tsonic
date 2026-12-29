# Checks of the shared compiler

Run `npm run design -- check` after building the shared compiler.
The [paired probes](../test/structure.test.mjs) exercise file coverage and
dependency directions. The [compiler architecture tests](../../../compilers/shared/test/architecture)
check the other properties below.

## Files

Rule 2 compares the skeleton and source trees in both directions. It accepts
a matching `core/storage/slot.ts`, reports a missing design and rejects an
extra `core/storage/unlisted.ts`. The path identifies the file uniquely.
The seed test compares the skeleton to the bootstrap inventory. The module
test checks directories, test ownership and the public files in the HLD.

## Dependencies

Rule 8 reads the HLD table and all compiler imports. The probes exercise
type imports, re-exports and literal dynamic imports, distinguish ordinary
strings and check the following denials against the shared HLD.

| Importer | Forbidden dependency |
| --- | --- |
| syntax/tree | types/rows |
| syntax/tree | names/resolution |
| names/resolution | types/formation |
| types/formation | program/rows |
| core/bodies | project |
| typing/calls | typing/choices |

The compiler tests still check cycles, static loading, external packages,
self imports, entry points, the bootstrap roots and ordering inside a
folder such as `signatures/types`. The reader of test dependencies also
understands URLs and paths to fixtures.

## Visibility

The public file column of the [module table](../../../compilers/shared/design/hld/modules.md#module-boundaries)
applies to every export, including future exports. For example, the module
test rejects an import of `typing/calls/candidates.ts` from `typing/choices`.
Rule 9 restricts individual declarations. Its [probes](../test/policy.test.mjs)
follow aliases, re-exports and references from writers. The verifier test
allows type references to `Verified` and restricts access to its constructor.

## Other evidence

The compiler tests check reached operations, access to published facts,
size limits, vocabulary ownership, unique labels, public package exports
and bootstrap composition. The [integration test](../test/shared.test.mjs)
generates a separate skeleton, checks it with Tsonic and introduces ten
errors in memory. It also compares all four generated writer trees.
