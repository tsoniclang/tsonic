# 1a. Ordinary managed forms at the last use

Make each choice on typed statements with the closed program in hand.
Keep operation and site numbers stable when omitting a node. The printer
may shorten a qualified type when selecting a name. Never edit rendered C#.
The following table records the outstanding cases at the start of this pass
and the required form. Parts 2–5 still govern identity, order and failure.

| Row | Existing limit | Required C# and evidence |
| --- | --- | --- |
| .NET memory | A read of an optional scalar can still allocate a cell. | Use the value directly where the connected uses only test or copy it. Keep an ordinary CLR owner for a retained location. No raw storage. |
| Forbidden names | The unsafe switch alone misses calls through managed APIs. | Keep the checked source and generated-output exclusions in part 8 for all ordinary builds, including installed clients. No new exception for a shorter form. |
| Usual forms | Even a closed optional integer can have a tag and a payload. | Choose `int?`, `HasValue` and a proved payload read for a scalar plus absence across compatible local and private direct-call uses. A field address, mutable or escaping arm, foreign signature, widening or unresolved use keeps the tagged representation throughout that connected component. |
| List or span | Projected reads can require a managed slice. | Use `T[]` for fixed storage, `List<T>` for compatible growth and `ReadOnlySpan<T>` for a call-bounded read. Use the shared storage group. Preserve a backing object for projected locations that require it. Never materialize an array to pass a span. |
| Loops | A bounded scan can lower to a condition flag plus a break in an endless loop. | Use a counted `for` when scan and sole exhaustion break head the body. Capture extent once. Advance the index at its old point, including on continue. Keep labels, steps, interrupted state and closing edges. Other loops keep the proved while or do test, or the ordered test inside the body. |
| Names and expressions | Generated counters and catch locals can hide a source name. Some copies survive to a scalar return. | Reserve generated locals actually needed by each routine. Suffix collisions only. Print the source operand at the sole adjacent use when no write, address, control transfer or change of evaluation intervenes. Return a final scalar expression directly with its check site. |
| Invisible releases | Eliding a task or a silent end can leave a surrounding region. | Remove vacated storage and empty cleanup regions. Preserve catches, selector resets, partial installs, every observable end and the relative order of errors. |
| Methods | Borrowed receivers with managed fields can still use a static helper. | Use a struct member for a direct unretained receiver represented by that struct. Keep explicit receivers for owner indirection, retained loans, release transfers and callable or public entry contracts. |
| Empty branches | A remaining negative arm may have a selector or passage test. | Omit effect-free empty choices. Invert the actual predicate for an isolated negative arm. Preserve reads with side effects and all failure bookkeeping. |
| Error locations | Physical braces and synthetic steps can advance a logical line past the source. | Map potentially failing operations and evaluated control expressions to their source. Restart the line after generated regions. Keep the checked-site table indexed by operation, with no empty pages. |
| Direct calls | A known target can still leave a copy of an unused callable. | Call a known body or the sole closed supplier directly. Drop unused plain descriptor copies only. Retain evaluations, environments, externally supplied choices and dispatch for a genuine choice. |
| Finished tasks | A private immediate callee can still have an unused Job wrapper. | Where every call is paired by the shared completion proof, emit the synchronous body under its source name. Preserve the wrapper for a program entry, dispatch, external entry or any ordinary call, including a saved task. |
| Runtime names | Even an imported, unobscured runtime type can be fully qualified. | Use the short spelling in generated routines with an import and an unambiguous name. Keep qualification across collisions, isolated namespaces and explicit boundary signatures. |

The first generated clients exposed a private dependency on a pending
action inside M0. A method that constructs a private environment, boxes
a view with a private action or calls a private release group stays with
that action in M0. Do not expand the visibility of the action.

A whole local list or map with plain item and key policies needs neither
a release instruction nor a storage finally. Keep explicit moves,
replacements, partial range cleanup and storage with an item policy.
A distributed scalar return may omit its slot when all touches form
adjacent store and return pairs. A pure operand copy may cross only
other independent pure copies to the immediate scalar expression.
Resolve imported identifiers individually inside constructed types too.

A typed use that the pass cannot account for excludes the substitution.
A missing shared fact does not authorize a second inference of ownership,
storage, readiness or failure in the backend.

## Local forms with existing proofs

Apply a proved ready call and wait pair even in a body with another
suspension. Require a direct synchronous callee, matching slots and
an empty close path. A physical frame keeps the other waits. Omit
only each paired task home and its storage cleanup. Count callers
using those same pairs for removing private wrappers. Use the same
bounded scan transformation in a task with its own interruption state.
Never move the saved extent through a label or a cleanup.

A scalar optional local in a task may use Nullable if all touched
positions accept it, including its frame slot. Keep external signatures,
wait outputs, kept places and escaping aggregate representations intact.
A private direct-only synchronous entry may take a read span when all
its uses fit the ordinary call-bounded proof. A direct call may consume
a scalar snapshot alongside literal operands. Preserve genuine callee
and argument side effects. Use the local runtime name resolver for
small float rounding and binding release actions. Map projected reads,
explicit ends and text extension at their supplied source position.
