# P01 | Decisions, not a monolithic checker

Read [the algorithm contract](../../CHECKER.md), [execution](../../LANGUAGE.md#execution)
and [the LLD closure rule](../../LLD.md#6-scheduling-and-closure). A
function with no statements is still a checked body. There is no
runtime result for `void`, not even an implicit null.

## 1. Operations and order

`check/session` is the sole driver. It takes `SourceProject`, returns
`Outcome` and owns local state for this invocation. Each operation below
gets only its named inputs. Return a completed owner by value or transfer,
never a writable interior view. For steps 2–5 null means a terminal
stop only. At step 6 absence can also mean no selectable declaration.
Observe a stop before the next call. A missing selection without a
stop or source diagnostic is an invariant failure.

| Sequence | Owner and operation | What must be true at return |
| --- | --- | --- |
| 1 | `project/input.admit`, `binding/modules.selectRoots` | Validated immutable units, one application root in this example |
| 2 | `syntax/declarations.parseModule` | One syntax owner with intact functions in source order, actual line index and completion state |
| 3 | `binding/scopes.bindProject` | All intact heads and scopes established, including unused helpers |
| 4 | `signatures/headers.resolveHeaders(syntax, bindings, reports)` | `Headers` with a canonical type table and one resolved signature per intact declaration |
| 5 | `check/bodies.checkBodies(syntax, bindings, headers, reports)` | `Bodies` with all successful body rows and required independent errors |
| 6 | `check/application.selectApplication(syntax, file, bindings, headers, reports)` | Unique application `DeclarationId` or no selection for a diagnosed/suppressed cause |
| 7 | `check/session` chooses final outcome | Limit first, then source rejection; no publication on either. Input failures already returned at step 1 |
| 8 | `checked/finalize.finish` | Consume the successful owners and selected declaration into a single readable program |

For steps 4–6 the inputs are read-only `Syntax`, `Bindings` and `Headers`
as applicable. The only writable argument is `reports: mut<Reports>`.
Step 4 also diagnoses invalid input domains. A rejected header cannot
supply a body or an entry; it does not remove independent siblings.
Steps 4–6 return respectively `Headers | null`, `Bodies | null`
and `DeclarationId | null`. If a table cannot be
represented, follow the capacity rule in [Diagnostics](DIAGNOSTICS.md)
at its allocation owner, before further work. Never convert a failed
capacity check into a missing header.

## 2. Headers

`types/formation` owns `Types`. Distinguish the built-in no-value result
`Void`, the value type `Boolean` and a callable with zero parameters and its
resolved result. Canonicalize by semantic result and parameter shape, not
declaration identity. In this grammar a bounded table with one cell per
builtin and one per actually used callable shape suffices. Insert on first
demand in declaration order, result before callable. No type record for
a missing annotation, alternate `number` domain, fabricated parameter
or overload trials. A helper and the entry can share a callable `TypeId`,
never a `DeclarationId` or an `EntryId`.

`signatures/headers` maps VoidType to Void and BooleanType to Boolean,
then requests the corresponding callable. Its `Headers` stores indexed
`resultType(decl)`, `callableType(decl)`, the result syntax identity,
and owns `types()`. No body facts at this step. No trigger to open a
body while resolving the next header. A private or duplicate declaration
still gets its own header so its independent body can be diagnosed.

## 3. Bodies and execution

For each bound function, in order:

1. Get its exact child block, `ScopeId` and resolved result. Require matching
   owners. The parser admitted a real block with zero children. A new
   statement kind cannot be treated as another empty block.
2. The open path reaches the end of this scope. A void result permits that
   normal fallthrough. A Boolean result requires a value: BODY01 at the
   closing brace `[block.end - 1, block.end)` with the result syntax
   as related site. This subtraction is safe only after the actual block
   is present. No guessed zero, absence, implicit return or vacuous success.
3. For each successful definition create one concrete `EntryId` and one
   `ContextId` for that entry. Retain declaration, function and block
   identities, callable and result, scope, and the one normal fallthrough
   exit. No formal handoffs, static substitutions, live loans, pending
   obligations, writes or exceptional edges. Empty sequences have count
   zero; do not create a fake operation to stand for an empty sequence.
4. Classify the four actual uses below, with that exact context. Publish
   a typed observation from the existing decision, not another inferred
   type or a general expression implicitly returning `void`.

| Node | Use variant | Actual associated data |
| --- | --- | --- |
| Function | Function declaration | `DeclarationId`, callable `TypeId`, concrete `EntryId` |
| BindingName | Defining name | That same declaration; never a runtime value read |
| Result type syntax | Type annotation | Resolved result `TypeId` |
| Block | Block | Body scope and ordered exits, with the single normal exit here |

The module node is the source container. It has zero contexts and no
executable use. Export is a flag, not an invocation. Delimiters and
trivia have no use rows. No synthetic call to `main`. These choices follow
[LLD section 5](../../LLD.md#5-read-surface).

`check/operations` owns immutable row shapes and private typed storage
for checked entries, use associations and exits. `Bodies` provides
`entryFor(decl)`, `contextFor(node)`, `useAt(node, context)`,
`exitOf(scope, context)` and ordered entry reads. Model the exact
relations even when there is one answer per key. Use the entry row
and role-specific payload for projections; do not copy the signature or
whole syntax per use. Store direct indices from the corresponding node
or scope, not a linear scan for each query. A rejected body cannot supply
a complete entry. No flow engine, universal scheduler or template machinery
is needed for this nonrecursive, call-free grammar.

## 4. Entry decision

`check/application` asks for the exact `main` family, then applies these
rules in order. This owner chooses the application declaration; it does
not mark other checked functions as startup roots.

- A duplicate family is already BIND01. Do not choose one or add ENTRY01.
- No binding or no export gives ENTRY01 at EOF or the private name respectively.
  Suppress ENTRY01 when syntax recovery could have hidden an entry.
- A unique exported declaration must have no parameter or generic slots
  (guaranteed here by syntax) and result Void. A real Boolean header
  gives ENTRY02 even though its body also leads to BODY01. Neither error is
  derived from the other. Detect this even if the body has no entry.
- A valid selected declaration is not acceptance. Unrelated BODY01, syntax
  damage, duplicates in helpers and limits all prevent publication.

For `export function main(): boolean {}` the first source report is BODY01.
ENTRY02 is discovered afterward. With room for both, sorting presents ENTRY02
then BODY01. With room for only one, `Limited` identifies the attempted
ENTRY02. Never choose the first sorted issue as the budget cause.

## 5. Session exit

On a successful path pass only syntax (including the selected unit),
bindings, headers, bodies and selected declaration into
[finalization](PUBLICATION.md). Drop admission scratch and unused inputs.
Verify exact closure before consuming owners. Do not keep a session
reference on each row. A second call on the same project starts from
fresh identity and counters. There is no global current compiler.
