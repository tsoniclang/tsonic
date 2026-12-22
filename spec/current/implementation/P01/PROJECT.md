# P01 | Project admission and application selection

Read [the slice](README.md), [LLD section 2](../../LLD.md#2-input-and-outcomes)
and [the limits](DIAGNOSTICS.md). The question answered here is **which
source is available and admissible**, not what that source means.

## One public input

The public module is `@tsonic/host`. Use named constructors with fixed
arguments in this order. The byte buffer and array spellings here describe
the Node client, not the portable implementation language.

| Constructor | Arguments | Meaning |
| --- | --- | --- |
| `ModuleKey` | `packageInstance: string, module: string` | Logical identity, not physical filename |
| `SourceInput` | `key: ModuleKey, logicalPath: string, diagnosticPath: string, utf8: Uint8Array, external: ExternalModule \| null = null` | Supplied text encoded as bytes; exact view, not its entire backing buffer |
| `EvaluationLimits` | `steps: uint32, frames: uint32, bytes: uint32` | Executed operations, active evaluator depth and cumulative logical storage |
| `ProjectLimits` | `modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32, depth: uint32, work: uint32, instances: uint32, evaluation: EvaluationLimits` | Explicit independent ceilings, zero is meaningful. [Active nesting](../P02/TREE.md) is a separate dimension |
| `ProjectRoot.application(key)` | `key: ModuleKey` | Select the module with the entry |
| `ProjectRoot.library(keys)` | `keys: readonly ModuleKey[]` | Ordered, nonempty library roots; [source closure](../P02/MODULES.md) |
| `ModuleMapping` | `packageInstance: string, specifier: string, destination: ModuleKey` | Importer's instance and one available destination |
| `SourceProject` | `root: ProjectRoot, inputs: readonly SourceInput[], mappings: readonly ModuleMapping[], limits: ProjectLimits, prelude: boolean = true` | Selected root and available inventory |

```ts
import {
    checkSource, EvaluationLimits, ModuleKey, ProjectLimits, ProjectRoot, SourceInput, SourceProject
} from "@tsonic/host";

const key = new ModuleKey("app", "entry");
const bytes = new TextEncoder().encode("export function main(): void {}");
const unit = new SourceInput(key, "entry.ts", "src/entry.ts", bytes);
const limits = new ProjectLimits(1, 31, 5, 0, 128, 21, 1, new EvaluationLimits(0, 0, 0));
const project = new SourceProject(ProjectRoot.application(key), [unit], [], limits);
const outcome = checkSource(project);
```

This is a **client** example. A source file on disk enters as original bytes,
not a JS string decoded with replacement characters. A client already holding
a JS string must check well-formedness before encoding: a lone surrogate
would otherwise become U+FFFD. No UTF-16-to-UTF-8 conversion inside scanning.
No caller-supplied spans, AST, callbacks, resolver, environment or options
interpreted as compiler decisions. Do not expose a second string entry.

## Exact split

| Owner | Operation | Postcondition |
| --- | --- | --- |
| `platform/input` | `InputList<T>`, `InputBytes`, shape and byte-view access | Validated primitives and short indexed borrows, no module selection |
| `project/input-data` | `ProjectRoot`, `SourceInput`, `ModuleMapping` and `SourceProject` constructors | Typed input data using the two platform input types |
| `model/project` | `ModuleKey` equality and stable ordering, `ProjectLimits` domains and `UnitSource` | Portable data only; define each shared type once, re-export it rather than making a Node twin |
| `project/input` | `admit(project: SourceProject, issues: mut<Problems>): AdmittedProject \| null` | Entire inventory validated, immutable text, no borrowed caller data in the result |
| `binding/modules` | `selectRoots(input: AdmittedProject, issues: mut<Problems>): Uint32Vector \| null` | Inventory positions to requested root ordinals plus one; zero for non-roots |
| `project/node` | `readProject(root: ProjectRoot, files: readonly FileInput[], mappings: readonly ModuleMapping[], limits: ProjectLimits, prelude: boolean = true, libraries: readonly SourceInput[] = []): FileRead` | Explicit files followed by supplied library inputs, or a separate IO error |

Dependency direction: `project/input-data` reads model and platform
contracts, never the reverse. In the seed declarations `InputList<T>`
denotes `readonly T[]` and `InputBytes` denotes a byte view. Only the binding
accesses those representations. Export the input types
from the root, not structural copies. Their job is to carry input, not
throw on bad data; admission owns validation.

A seed client can supply a dense array and typed byte views. Contain
their representation in the storage binding: indexed count and checked
read, view length and strict decode. No direct array operations or
`Uint8Array` in the portable algorithms. Use one synchronous read of
each input field at admission. Input records own their opaque input lists
and byte views. One input window borrows the inventory through canonical
decoding. Observe the rows in order and keep their original positions.
A descriptor copies the validated key and paths and owns an opaque
read handle for the exact byte view. Revisit the original input by
position in the window when validating the decoded text, then read its
optional external module. Only decoded units and validated rules enter `AdmittedProject`. Require ordinary, non-shared,
non-detached byte views. Never retain an address across mutation. Unsupported
external representations are invalid data, not an opportunity for
duck typing. Safety against arbitrary hostile JS execution is not a
language feature.

Store the root selection as the application flag supplied by the two
root factories. Accept exactly `true` and `false` for that flag, the
prelude choice and the retention and reentrancy flags on external
contracts. Test these values without coercion. A malformed flag fails
at its own envelope or contract field.

## Admission order

1. A malformed project envelope, inaccessible nominal fields, missing root
   key, malformed key, non-Boolean prelude choice or invalid limits give `Invalid`. Root keys and unit
   metadata consist of nonempty well-formed scalar strings. Use the P00
   unsigned check for each limit; no default, truncation or coercion. Zero
   permitted sources with one supplied source is `Limited`, not a bad limit.
2. Check inventory count against the module limit **before** acquiring
   any row. Admit all mapping positions against work before the first mapping
   read, then copy their validated keys and labels. See [binding rules](../P02/MODULES.md).
   Validate dense shape and required metadata on the supplied source rows.
   No reading bytes at this step. Invalid shape must not accidentally
   succeed because the missing row was not reached by the parser.
3. Order admitted descriptors by the exact pair (package instance, module)
   using ordinal UTF-16 lexicographic comparison, first unequal component
   wins. This is compiler ordering, not a new string operator for users.
   Implement the comparison as a text-library operation; no locale,
   normalized spelling or delimiter-joined key. Sort small indices, not
   payloads. Use bottom-up merge of index runs, capped at the remaining
   count before adding each run length. Keep two fixed buffers, each
   with exactly one unsigned word per input. Write ordered pairs of
   original positions directly on the first pass. Choose the first
   destination by pass parity. Subsequent passes alternate the read
   and exclusive output roles with the final run in the result owner.
   Preserve input order on a tie. No resizing or moving either buffer
   while a pass has access to it. An empty or singleton index needs
   only the zero-filled result. A single pair writes directly into it.
   No recursive sort, comparator supplied by a client or joined keys.
   Equal adjacent keys are `Invalid`, even for identical text
   or a non-root row. Do not conflate coincident diagnostic paths with
   module identity. Keep order independent of input enumeration.
4. Visit each descriptor in canonical order. Read the view's byte count,
   charge the entire view before decoding, then decode exactly once with
   `platform/utf8.decodeSource` against the pre-debit remaining budget. Do not
   debit again in that primitive. The decoder returns a typed choice
   of source text or a failure with a capacity flag. A set flag gives
   `Limited` and a clear flag gives `Invalid` for malformed UTF-8.
   Preserve BOM, CRLF, NUL and exact
   text. Decode all supplied inputs, parse only the reached ones. A source
   syntax error in an unreached module is irrelevant; bad encoding in it
   is a bad input inventory. Stop at the first failing decode or limit.
5. `project/input` owns `AdmittedProject`, the root and dense rows with
   canonical internal `ModuleId`. Each private `UnitSource` has read-only
   `id()`, `key()`, `logicalPath()`, `diagnosticPath()` and `text()`
   (immutable `SourceText`). Only admission sets the ID from the final
   order. The project supplies `isApplication()`, `rootCount()`, `rootAt(position)`, `limits()`, `count()`,
   `keyAt(position)`, `unit(id)`, `mappingCount()` and `mapping(position)`. Lookup uses the same pair comparison, not
   the caller's object identity. `selectRoots` finds each requested key or
   returns `Invalid`, never a scan for a function. A fresh equal key
   selects the same unit. A duplicate is rejected at step 3, not hidden
   by a first-match search.
6. Root selection and path indexing borrow the admitted rows. Discovery
   then consumes the inventory. Take each reached unit by its original
   module ID exactly once, leaving the other positions stable. Syntax owns
   the unit with its decoded text and external rules. Resolve imports
   against that parsed unit. Release the remaining descriptors and texts
   when discovery finishes. A single selected module
   may have internal ordinal 7 but public enumeration position 0. Do not
   treat position as identity. No dependency on caller mutations after
   `checkSource` returns, even for text not yet inspected through a reader.

`Problems` here is the [input/stop sink](DIAGNOSTICS.md), not authority
to emit arbitrary source diagnostics. Null is permitted only with the
corresponding recorded cause. The scanner never sees a malformed envelope.

## File client

`FileInput(key, logicalPath, diagnosticPath, physicalPath, external)`
carries the same module key, source paths and optional external contract
as `SourceInput`, with a physical path in place of bytes. Omission of
the contract means null. Forward it unchanged to project admission,
which owns identity and revision checks. The Node adapter reads those
paths synchronously, once, in caller order; it never guesses that a module
exists because a file has a matching name. No glob, tsconfig, environment
discovery, module loader or per-import filesystem consultation. Return a
typed `FileRead` of project or IO failure (file position, path, operation
and platform error code). IO failure is outside the four checker outcomes:
the checker has not received a project. Don't label bad UTF-8 an IO failure.

The file adapter constructs the exact public inputs and its client calls
`checkSource` once. Input acquisition precedes the checker; its memory and
file IO are not silently billed as semantic work. Do not export the adapter
from the pure root. Exercise it directly from its own integration test,
and test the package boundary in a separate root-only consumer.

The [portable frontend inventory](../../SELF-HOSTING.md#p00-source-inventory)
is one client of this file operation. Its explicit source list and pinned
library declarations supply the ordered root keys. Adding input libraries
never changes the indices used for physical read failures.

## Handback

Demonstrate byte subviews with junk on both sides, fresh equal root keys,
key pairs that collide under naive concatenation, duplicate keys, malformed
headers, a missing physical file, an absent root, unreached bad syntax,
unreached malformed bytes and mutation of supplied buffers after checking.
Prove the exact byte and module cuts in [Verification](VERIFICATION.md).
Do not implement the P02 resolver or a one-file shortcut.
