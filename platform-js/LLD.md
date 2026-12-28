# JavaScript operations for common

## Package selection

Resolve `@tsonic/platform-js` for the private `platform:` prefix on the
`js` target. The [common contracts](../common/contracts/floor.json) own
signatures and effects. Select only operations reached by common code.
The public packages `globals-js` and `node-js` call Node directly for
operations it already provides. No platform package imports a public
provider.

## Reached operations

Use the checked language operations directly. A second declaration for a
built-in would duplicate its effects and ownership facts. No external
module is needed for this set. Keep the package private.

| Common operation | JavaScript selection | Contract case |
| --- | --- | --- |
| new, push, view | Create an initialized list, transfer one item per add and lend a checked slice. | [Translation](../test/contracts/common/patterns.ts) constructs alternatives and views their terms. |
| equal | Compare text keys by their scalar sequence without normalization. | [Captures](../test/contracts/common/search.ts) looks up a named capture. |
| step, part | Read a scalar and the next position on the original text. Slice only at checked boundaries on equal text. | [Letters and search](../test/contracts/common/letters.ts) includes supplementary characters, overlaps and foreign positions. |

The focused case in `test/floor.ts` checks those six operations together.
Include an end position, equal texts built separately and a position from
another text. No host wait service, thread primitive or second map is
needed by these cases.
