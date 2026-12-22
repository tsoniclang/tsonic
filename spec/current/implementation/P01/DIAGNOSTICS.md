# P01 | Failures, limits and ordering

The [LLD](../../LLD.md#7-diagnostics-and-failure-isolation) owns the outcome
law. This page fixes the P01 charging points and causes. There is no
fallback checker and no render-and-parse error protocol.

## One cause, one producer

`model/admission` owns nominal `InputIssue` and the `Problems` sink.
`model/issues` owns `Diagnostic`, its read-only ranges and the `Reports`
sink. The input issue range belongs to the invalid outcome. Each code below denotes a named
constant, not a message to parse. Give clients a stable `code()` spelling
as shown. Use typed constructors for the facts in each family, never
arbitrary data indexed by the spelling. Keep messages out of core storage.
These codes are separate from the acceptance IDs in Testing and the V
numbers in the workbook. A diagnostic has one producer; another phase
can refer to its site but cannot emit it again.

| Input code | Producer and primary data |
| --- | --- |
| IN01 | Invalid envelope, evaluation envelope, root shape or root key: field |
| IN02 | Invalid limit: first field in modules, bytes, nodes, diagnostics, depth, work, instances, evaluationSteps, evaluationFrames, evaluationBytes order |
| IN03 | Missing row, malformed key/path or invalid byte view: inventory field |
| IN04 | Duplicate module: repeated key |
| IN05 | Malformed UTF-8: module key and diagnostic path |
| IN06 | Missing requested root: requested key, from `binding/modules` |
| IN07 | Repeated library root: repeated key, from `binding/modules` |
| IN08 | Invalid mapping shape, owner, specifier, destination or duplicate mapping; destination key when validated |

Record exactly one input issue for this slice. Use [admission order](PROJECT.md#admission-order)
as follows: validate envelope and root, then limits, count, row shapes,
duplicates, decoding, root selection. For a malformed set of rows prefer
missing row, then key, logical path, diagnostic path, byte view. Report
the offending field category, not an arbitrary input position as identity.
For repeated keys choose the first in canonical order. Invalid inputs have
no syntax spans. Do not invent offset zero in a file that does not exist.

For the later syntax codes see [name and literal scanning](../P02/SCANNING.md)
for SYN07–SYN11 and [return boundaries](../P02/EXPRESSIONS.md#parsing)
for SYN12. The table below lists the original P01 producers.

| Source code | Owner | Required location and facts |
| --- | --- | --- |
| SYN01 | scan | Unterminated block comment: opening slash through EOF |
| SYN02 | scan | Illegal source scalar in token position (e.g. NUL): that scalar |
| SYN03 | declarations | Expected token or production: actual token span, expectation and actual kind |
| SYN04 | declarations | Missing body after a complete result: semicolon or EOF, name as related site |
| SYN05 | declarations | Reserved binding name: name span and spelling |
| SYN06 | declarations | Outside implemented syntax: first unsupported scalar or token span, production being entered |
| BIND01 | scopes | Duplicate definition: later binding name; earliest definition's name as related site |
| ENTRY01 | application | No exported entry: EOF if absent; the binding name if a unique private `main` exists |
| ENTRY02 | application | Exported `main` has a non-void result: result span, actual and required result type |
| BODY01 | bodies | End of value-returning body reached: closing brace span, result type and related result span |

`model/token` owns the closed `TokenKind` domain from the [scanner
table](SYNTAX.md#a-scanner-contract), not the logic that classifies
text. `model/issues` uses it for actual tokens. An expectation is one
literal token kind or the named production BindingName or Result. For
SYN06 name the production entered: Declaration, BindingName, Parameters,
Result or Block. Use named primitive result facts Void and Boolean for
ENTRY02 and BODY01, not references to a TypeId in a discarded program.
No model import from syntax, binding, types, session or publication.

Each source diagnostic carries the actual module key and path, source
span and category. Record related sites in the producing rule's order.
Record spans at discovery. Resolve zero-based lines and UTF-16 columns
on rejection from the completed cursor index before releasing it; no
line table or program in a diagnostic. A file reader is not required to
render an error. SYN06 means unsupported **in
this implementation**, not necessarily illegal in Tsonic. Do not use it
for a missing component of an otherwise implemented declaration.
Use the exact precedence in [Syntax](SYNTAX.md) and [Checking](CHECKING.md).

Syntax implements the source index with one operation returning a
resolved location for a source span. Select its exact file by key,
validate the span against that unit and obtain line and column together
from one search of the completed cursor. A diagnostic owns the resolved
primary and related locations and the published scalar facts. Discard
the original finding and pending span trail with the session. An empty
related range needs no backing list.

After a specialization attempt, retain its nonempty request chain
once for the contiguous group of new findings. Charge each finding for
the incoming sites and its existing trail in that order before attaching
the chain. At publication retain the original related location, then the
existing trail, then the inducing calls nearest first. Omit the first
call if it is already the original related location. The association
must survive sorting and ends when the locations have been resolved.

## Counter ownership

`model/limits` defines `LimitIssue`, the charge site (including the
source code being attempted) and the unsigned capacity operation.
Both sinks use the same limit types. Do not import issue
payloads into `model/limits`; the attempted code is sufficient at a stop.
There is **one** definition of each fact.
The session owns two successive narrow sinks, not two whole-session budgets:

- `Problems`: shared by project admission and root selection. Has
  `admitModules(limits, count)`, `remainingBytes()`, `admitBytes(key, count)`,
  `invalid(issue)` and a terminal input/limit read. Count admission is
  one shot. Begin with an empty sink. After validating the envelope and
  limits, admit the count and install the byte ceiling in that operation. A bad
  envelope or ceiling can therefore be reported without trusting it.
- `Reports`: starts after successful admission. It stores the one node
  counter, the one diagnostic counter and the source-issue rows for the
  whole check. `admitNodes(site, count, span)`, `report(issue)`, `stopped()`,
  `hasErrors()` and a final consuming read. Never pass callbacks that can
  resume the session. A scanner may report; only the syntax builder may
  admit nodes. Construct with the selected key, diagnostic path and the
  validated limits from admission. Neither sink can read syntax or choose
  language meaning. The final consuming read takes the completed line
  index only for source rejection.

`Problems` and `Reports` both expose `stopped(): boolean`. A physical
refusal uses `Problems.capacity(key, byteCount)` during decoding or
`Reports.capacity(nameSpan)` when interning the binding. The owning operation
returns null or false immediately after recording it. A bad input ends
`Problems` with an input issue, not a limit. No sink is needed to render
a completed issue. Never build a second account from raw project fields.

At a source debit with no evaluation chain, supply the operation
and span directly. Materialize the charge site on first refusal only.
Preserve the previously constructed chain for an evaluation debit.
Trial marks save only a count. Restore only speculative syntax nodes
or abandoned diagnostic rows and only while the session is live.
A refusal is terminal. No trial can restore consumed work, instances,
evaluation steps or allocated bytes.

Each debit returns a boolean. A refused debit records **once** the
dimension, admitted count before the request, requested increment,
ceiling and cause site. The cause is the actual input activity (inventory
or module key) or current module, operation and span. During evaluation
`site.request()` points to the inducing constant read or original request,
then to the preceding read, ending at null. Do not invent calls for syntax
nesting.

Each live evaluation has one request history. A site records its span and
the length of its active prefix. An inducing edge writes the parent span
at the next position. Syntax nesting reuses the same prefix. Siblings may
reuse positions beyond that prefix. Preserve the history with a suspended
evaluation, including when a separate scalar query runs during a fault.
On refusal transfer the history to the limit and expose only the refusing
site's prefix, nearest request first. Each reader step takes constant work.
No failure needs to traverse the stack or allocate a copy of the chain.

Check supplied widths first. A view wider than UInt32 cannot be truncated to create a
request: report byte capacity with the original external width, before
converting it to a row length. Preserve it at the input binding.
The full requested width uses uint64. Only a successful checked
narrowing supplies the uint32 input to the byte counter, including
zero. Widen a refused counter request exactly for the same observation.

| Dimension | Before what | Cost and site |
| --- | --- | --- |
| evaluationSteps | Admitting an executed evaluator operation | 1 per executed node; no re-execution on a cache hit |
| evaluationFrames | Pushing an evaluator frame | Active frames before push, request 1 |
| evaluationBytes | Allocating evaluation storage | Cumulative logical bytes; see below |
| instances | Registering a concrete checked body | One per distinct key, not per call; open templates do not execute |
| modules | First descriptor lookup or proportional work buffer | Supplied count once, inventory |
| bytes | Decoder or text allocation for each admitted descriptor | Exact byte count including BOM/trivia, canonical key order |
| nodes | First scan for a reached unit | 1 module node at `[0,0)` |
| nodes | Commit of each complete function, before any of its syntax rows or name insertion | 4 nodes at the full declaration span, atomically |
| diagnostics | Retaining a source error or its related rows | 1 per primary, at the attempted issue's code and span |

If a host cannot represent an otherwise admitted input or a primitive
explicitly reports physical exhaustion, distinguish that capacity cause
from a configured budget refusal. Record the operation, original bound,
site and observed capacity failure, not a fictional one-below charge.
Do not catch unrelated host exceptions or promise recovery from process
termination. IO failures before project acquisition are not compiler limits.

Use `fits(used, request, ceiling)`, then increment. Zero cost fits an exact
end. Never admit a prefix of the four-node group. The single pending token,
four local spans and an uncommitted declaration need no proportional row
storage. Input indices are bounded by modules, line starts by admitted
text, distinct names and semantic rows by admitted syntax. Charge
variable dependency trails as work before retaining them. Diagnostic ordering uses at most a
bounded index per retained issue. No charges per lookahead, repeated reader
calls or per platform reallocation.

### Scalar evaluation

Use the project account even when gathering facts for ordinary checking.
Charge one semantic work unit per lookup or input edge, including a cache
hit. A new operation then checks step, active frame depth and frame storage,
in that order. Eligibility inspection without execution needs the frame
and storage but no executed step. Never ask for a truth value on a known
unreachable edge just to derive control flow. Static checking of that
syntax, including independently required index or shift facts, still applies.

Meter logical storage, not object sizes in the platform process. A scalar
slot is 16 bytes for its form, domain and two payload words. Strings refer to
already admitted source text. A scalar frame costs 64 bytes: a 16-byte
cursor and two operand slots plus result. Charge 128 bytes of temporary
arithmetic workspace (eight slots) before a numeric operation or conversion
after its inputs succeed. Charge 16 for a materialized scalar even if its
initializer was already evaluated by another constant. Popping releases
active depth only. Thus `const sum=1+2;` needs 3 steps, 2 simultaneous
frames and 336 bytes: three frames, one scratch reservation and one result.
With 319 bytes the request for 128 at 192 fails before the addition.
An explicit `comptime(1+2)` in a return statement uses four frames
in total (three simultaneous) and one result, hence four steps and
400 bytes. Its target names the operation; it is not another operand.

A source call uses an expression frame and reserves one scalar slot per
argument before opening it. A writable argument uses its 16-byte slot
for the evaluation-local address. Charge its selection at the argument
as one step with one active frame; do not allocate a second operand or
read a payload to obtain an address. Bindings reserve a slot on execution.
Each reached statement or block control cursor costs one step, one
active frame and 16 bytes; revisiting a loop body pays again even if it
is empty. Expression uses within a statement pay their own charges.
A release step remains live during its hook. Count the hook activation
and all open statement cursors when the hook enters an expression or
releases a local. The hook activation ends before field descent.
A parked initializer's live frames, including open cursors, count while
checking its callee and all nested dependencies. Restore that depth on
resumption, not the consumed units. Thus `const n = comptime(square(8));` for a direct
`return x * x;` has six expression frames, two cursors, one argument,
one scratch reservation and two materialized results: eight steps,
five simultaneous frames and 592 bytes.

## Control flow

1. The first input refusal ends admission. `Invalid` is not capped by the
   **source** diagnostics limit. A missing root and a bad body are not
   competing causes: no file is parsed without an admitted root.
2. Source errors are recoverable as specified. `report` records them once
   and returns true if retained. `hasErrors()` is not `stopped()`. Never
   republish a borrowed error at a caller. Record errors in execution
   order, sort only for the final rejection.
3. After **any refused debit** return immediately. Reusing the sink returns
   the same first limit and changes no count, diagnostic or source state.
   In particular do not advance the cursor, intern a name, allocate a row,
   sort issues, call another owner or finalize a program after refusal.
   Releasing private state is still required. A stop after earlier errors
   yields `Limited` only, never a truncated `Rejected`.
4. With no stop, check intact siblings. Suppress derived findings whose
   prerequisite failed. For `Rejected` order by canonical module, start,
   end, family (SYN, BIND, ENTRY, BODY), numeric suffix, then related spans in
   lexicographic order. Never sort by locale, rendered text or heap
   identity. The [fixture table](VERIFICATION.md) checks both actual
   report order at a limit and final sorted order.
5. An internal impossibility (e.g. a missing row below an admitted count)
   fails the run as an invariant defect. Do not manufacture a source issue
   or expose an accepted program.

`ReferenceIssue` belongs to [reader queries](PUBLICATION.md), not these
sinks. A bad query after publication cannot change the outcome or spend
compilation budget.
