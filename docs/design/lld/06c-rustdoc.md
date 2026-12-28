# 6C. Rust declaration identities

## 1. Signatures

In `libraries/forms.ts` a type variable has a binder in the current
function or its enclosing declaration, or a checked conversion from a
bound. Self needs the enclosing type. An implementation's extra
parameter cannot become a free type in a published signature. Omit
the unsupported overload with its reason and keep the others.

Unit denotes a void result. It cannot fill a type argument of a
declared Tsonic class. For an outer result that names a local closed
alias of the standard Result, follow its checked definition and apply
the normal two-arm conversion. Do this before requesting any named
types. An alias and its right hand side can have identical leaf names
and different definition ids. Never let the alias bind its own use of
another type. Test a formatting result, the unrelated Result enum,
and a trait implementation with an extra generic on a concrete owner.

## 2. Public methods absent from the JSON

The pinned standard library adds public inherent methods in a crate
other than the one that defines the receiver. The JSON omits them.
Keep the complete missing set on named types in `libraries/standard.ts`.
Each entry specifies the compiler release, supported target triples,
defining crate and canonical type, public path, method and exact
signature. For 1.98.1, x86_64-unknown-linux-gnu and aarch64-apple-darwin,
the owner is core::io::error::Error, exposed as std::io::Error.
Its two added safe static methods are last_os_error() -> Self and
from_raw_os_error(i32) -> Self. raw_os_error is already a normal member.

In `libraries/shapes.ts` merge the rows with the owner's ordinary
members before publication. Check the standard crate identity, version,
rustdoc target and canonical type. A same-name declaration from rustdoc
is an error requiring review and removal of the redundant entry.
Never apply these rows to another version, target, crate or type.
Renaming an import leaves all members intact. Emit the standard
public path even for a lookup through a reexport. There is no
recovery by method spelling at a call.

In `test/libraries/standard.test.mjs` check the active expanded source
of std for the selected target, including macro output. Compare public
inherent methods added on named types under rustc_allow_incoherent_impl
with the pinned set. Resolve the defining identity through the public
reexport. Compare the public members against rustdoc in both crates.
Compile an exact fully qualified function item for each row using
that target's pinned rustc, including receiver, safety and bounds
where present. Reject missing, stale, duplicate and conflicting rows.
Run the proof for each supported triple with its target libraries.
This verification belongs to the target tests only.
