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
carries that target, its contract and the exact acknowledging call site,
if any. UnsafeTarget identifies the imported core value; Unsafe and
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
