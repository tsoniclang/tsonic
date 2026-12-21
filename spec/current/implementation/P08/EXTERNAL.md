# Contracted source calls

[External declarations](../../BOUNDARIES.md) define trust. The source side
of an import is a real checked signature, not a runtime provider.

## Identity and inputs

Attach an ExternalModule to the exact SourceInput for a binding file.
It names the package instance and module, the provider-independent binding
revision and the exact declaration text. Validate against decoded text
before taking any authority. A revision label is not proof of content.
Operations are in source order, keyed by the UTF-16 start of the complete
declaration including export. A pin fixes the name, signature and input
order by construction. Do not parse or allocate a second declaration tree.
Resolve the file through ordinary imports and keep the same identity across
aliases. A release of the provider is a separate target input.

Reject malformed descriptors, unmatched module/text, repeated or unordered
positions and invalid ranges at project admission (IN09). Debit the existing
inventory account before opening a vector. Copy only the validated facts
needed past admission. For each reached module require a one-to-one join of
external functions and contracts. An excess contract, missing operation,
wrong site or contradictory source signature is a source diagnostic.
Do not grant a program entry, storage or a body to an external declaration.

After the join, the binding index identifies an operation by the definition
and its position in that file's contracts. Keep both in one key. The source
unit in the syntax tree owns the validated rules. Project them from that
tree using the key so the returned loan depends only on the tree. An
unbound declaration can lack a key during diagnosis. A selected external
call always requires one.

## Contract and execution

A source binding has one ordered rule per formal. Its slot, not a parameter
name, identifies the destination of an effect. Write summaries are separate
for normal and exceptional completion. A write to caller storage needs an
exclusive input. Borrowed state cannot be retained. Ownership passes at
handoff and is not given back on error. A callback references an actual
callable slot. Escaping callbacks require ownership and independent storage.
No operation can leave a writable input empty on either exit. The resolved
signature is the authority for actual type, origin, access and transfer.
A normal result and a signalled failure are distinct outcomes. Preserve
thread affinity, reentry and completion conditions in the checked program.

Select by ordinary applicability and ranking, then check the selected
contract. The core unsafe operation accepts exactly a literal parameterless
expression arrow. Bind the arrow body as an inline occurrence at the call
site. Only the directly selected call is acknowledged. The callee, arguments,
nested calls and functions retain their own obligations. There is no
closure allocation, activation, repeated argument or new runtime operation.
Disallow escape of an unsafe operation as an unrestricted value. A declared
exclusion of the signed minimum rejects the known minimum even inside an
acknowledgement. A named residual condition remains a caller obligation;
neither proof synthesis nor a runtime assertion is implied. No external call
executes while checking or interpreting a required constant.

The checked declaration exposes the selected source revision, operation
and exact ordered rules. The checked call exposes that declaration, selected
signature, actuals, arguments and acknowledgement occurrence. It never
refers to an internal entry or a provider address. Check E08, E09 and the
F03 sink with renamed exports, wrong revisions, reversed overloads,
nested unsafe calls and missing providers at their respective owners.

## Source actions and diagnostics

Use the same overload family for source and external functions. An
ExternalTarget selects one declaration and its actuals. ExternalCall
carries that target and the exact acknowledging call site, if any.
The target declaration identifies the admitted contract through its
defining file and bound slot. Resolve the optional position before lending
the admitted rules. A public declaration provides a read-only view of the
same rules, including the ordered parameters. The defining unit retains
the parameter storage. Read that contract for both exits, condition
checking, specialization and closure. A selected external declaration
without its contract is an internal error. UnsafeTarget identifies the imported core value; Unsafe and
Acknowledgement retain the user-written call and arrow around the selected
external operation. Grouping does not change their roles. No body demand
is enqueued for an external template; prepare the selected signature and
ordered actuals in the requesting instance. A known false condition must
also be detected after substitution, using the same scalar facts as shifts.

EXTERNAL01 is a missing, extra or misaligned contract. EXTERNAL02 is a
contradiction with a signature or exit. UNSAFE01 rejects a missing
acknowledgement or escape as a safe callable. UNSAFE02 rejects a wrong
shape, target or unnecessary acknowledgement. UNSAFE03 points at the
contradictory argument and relates it to the formal. None of these rules
allows selection of a less applicable overload.

## Actual storage on each exit

Keep a single interpretation of write rules for candidate comparisons and
the selected operation. None preserves the existing refinement. Contents
invalidates projections but not the current discriminator; Replace also
invalidates the selected place if its whole storage was handed over.
A writable narrowed payload is not the enclosing union. For a fallible
external call record the failure path from the pre-return state, apply
only its failure writes, feed the enclosing handler, then rewind the path
before applying normal writes. Transfers already made at handoff are not
reversed. Never feed a catch from the success state.

An acknowledgement is transparent to result delivery. To obtain the
provider of a loan or an implicit copy, follow grouping and the checked
Unsafe occurrence down to the single selected call. Keep the original
occurrence for attribution. Neither the inline arrow nor the outer call is
a second grant. In particular, moving the result of a contracted operation
does not make an aliased input independently owned.

## Escaping storage and forwarding

Use the same lifetime inputs at every unscoped handoff: a retained foreign
argument, a persistent reference field, a Shared or Mutex payload, and a
deferred generator input. Inspect the selected actual after capture
acquisition, not the spelling of its type. A transferred callback owns its
environment but may still borrow its contents. Distinguish a dependence on
the storage of a formal from forwarding loans already carried by its value.
The former cannot escape; the latter imposes an independence requirement
on that formal, checked at each actual.

For a write follow the actual stored projections back to their owner,
including fixed elements and protected payloads. A field inside a value
inside a reference object is still persistent. In `holder.row.cb = f`
it is not enough to ask whether Row itself is a reference. In
`guard.value.callbacks[i] = f` the lifetime of the lock does not bound
the lifetime of the callback. Check f's actual environment as for the
initial installation; writing an unrelated local row is not an escape.
Check a loan-bearing mutable argument separately for preservation of
the original backing on both success and failure. An unscoped write
through open storage retains its source obligation for substitution;
never classify an unknown element as detached by default.

At the generic definition record independence for the incoming value
according to the selected path. At closure prepare the actual destination
storage and reject a structurally borrowed payload (including a nonempty
array of views) at that same unscoped boundary. Do not treat all callable
values as borrowed: a closed function with no environment can be stored.

Retain sparse edges from a receiving formal to its actual lifetime roots
only for values that carry obligations. Seed demands at unscoped uses,
propagate to callers once per formal identity, and stop at a real local
borrow with ORIGIN02. Recursion needs no execution or body cloning. A
known literal or immutable function alias uses the same selected source
as affinity and failure checking. Unknown dispatch has no non-retention
promise for an owned input. A known foreign slot that does not retain
has no such demand. Abandoned candidates and failed loop iterations
rewind edges. Publish the resulting input requirement on the checked
formal occurrence, not the temporary edge list.

An expression temporary supporting a prepared view is a local origin.
For `consume(new View(new Item()))`, keep the Item occurrence as well
as any loans it carries. A synchronous consumer may use the view during
the call. A consumer forwarding it to retained storage requires an
independent input, which fails at this call. An immediate loan never
authorizes a stored local or a return to outlive the expression.

For example, if `install(cb)` forwards its owned argument to a retaining
external, wrapping that call in another function cannot make a closure
borrowing a caller local safe. An independently captured snapshot has no
such loan. Recheck storage with the actual closed types in a specialized
body: a callback type alone is neither proof of a loan nor evidence of its
absence. Use the ownership profile for stored view fields, including
nested aggregates and nonempty arrays; do not build a second type walker.
