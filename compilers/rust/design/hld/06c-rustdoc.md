# 6C. Rust declaration identities

## 1. Signatures

In `reader/forms.ts` a type variable has a binder in the current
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
Keep the complete missing set on named types in `reader/standard.ts`.
Each entry specifies the compiler release, supported target triples,
defining crate and canonical type, public path, method and exact
signature. For 1.98.1, x86_64-unknown-linux-gnu and aarch64-apple-darwin,
the owner is core::io::error::Error, exposed as std::io::Error.
Its two added safe static methods are last_os_error() -> Self and
from_raw_os_error(i32) -> Self. raw_os_error is already a normal member.

In `reader/shapes.ts` merge the rows with the owner's ordinary
members before publication. Check the standard crate identity, version,
rustdoc target and canonical type. A same-name declaration from rustdoc
is an error requiring review and removal of the redundant entry.
Never apply these rows to another version, target, crate or type.
Renaming an import leaves all members intact. Emit the standard
public path even for a lookup through a reexport. There is no
recovery by method spelling at a call.

In `test/reader/standard.test.mjs` check the active expanded source
of std for the selected target, including macro output. Compare public
inherent methods added on named types under rustc_allow_incoherent_impl
with the pinned set. Resolve the defining identity through the public
reexport. Compare the public members against rustdoc in both crates.
Compile an exact fully qualified function item for each row using
that target's pinned rustc, including receiver, safety and bounds
where present. Reject missing, stale, duplicate and conflicting rows.
Run the proof for each supported triple with its target libraries.
This verification belongs to the target tests only.

## 3. Demand and omissions

`command/describe.ts` takes named imports and the full set of member
spellings from the shared question. In `reader/describe.ts` start
from those imports and follow declaration dependencies. Keep the
complete layout, hidden fields, constructors, iteration protocol and
required trait members. For normal method lookup `reader/shapes.ts`
takes the complete overload family for each requested member spelling.
An independent full library inspection still describes all members.
Select before requesting the dependencies of those signatures.
Unrelated methods must never create type requests.

Resolve the requesting folder and specifier first. In
`command/describe.ts` keep one request for each resolved library
instance and public module. Redirect later folder and specifier pairs
to that request. Add every new name there, including dependencies
found later. A whole module request includes every named request.
Revisit the module only when the selection grows. Follow each reference
and forward from the folder of its own resolved request. A second
installation with a different identity keeps its own selection.

The application supplies one tsonic_runtime crate. Resolve every import
of that crate, including a dependency or forward from any library, through
the application's checked Cargo edge. Both sides of a call must see the same resolved type. Check that a package with no runtime dependency introduces none.

In `reader/describe.ts` distinguish a forwarded public spelling
requested for export from a type needed by a local signature. A
reexport alone introduces no local binding. For a type used both ways
publish the local type reference and the public reexport with the same
defining identity. A signature dependency alone grants no export.
Check a direct address import together with descriptor conversions
from another package and a listener result naming a forwarded enum.

In `reader/overloads.ts` retain the arity and any known input shapes
of every omitted candidate, excluding its receiver. In `reader/links.ts`
preserve them along with the reason. Publish these in the ordinary
omission table. Keep unknown positions unconstrained. An omitted
candidate that could affect resolution must diagnose the use. A
contradiction in a published declaration remains an error in the reader.

`reader/document.ts` indexes the target's closed primitive aliases
by canonical identity from the matching core JSON. Reuse this index
across the question. `reader/forms.ts` resolves local alias chains
to that same primitive before classification, retaining native widths.
Use defining ids and guard cycles. An absent definition has no inferred
width. `reader/describe.ts` includes same-module forwards required
by a signature, even when only the dependent item was requested.
Setters and iteration declare all required element types. Verify
renaming, a second package, a required and an unrelated method,
a missing competitor, a forwarded duration and a target integer alias.

## 4. Value and type names

A module may export one function and one nominal type at the same
Rust path. Give the type its ordinary source spelling and append an
underscore to the function spelling in `reader/describe.ts`. Retain
its exact Rust path for linking. Give its declaration a distinct value
id. Detect collisions after escaping. No unrelated item or duplicate
type may silently win a spelling. In `reader/shapes.ts` prefer the
evaluated scalar constant from rustdoc to the original expression,
including for hexadecimal literals. Strip only the verified primitive
suffix, also through a target alias. Remove decimal digit separators
from rustdoc's evaluated integer before parsing at full width.
Preserve the sign. Never evaluate a Rust expression in the reader.
Check a renamed function alongside its type, an integer constant whose
type is a native alias and the full unsigned 64-bit maximum.

## 5. Target availability of standard traits

The standard library document includes extension traits for other
systems. In `reader/homes.ts` follow the explicit module availability
predicates of that document for the selected target. Interpret the
documented Unix, Windows, target_os and target_vendor conditions against
the rustdoc triple. Exclude the inactive module and its implementations
from method selection in `reader/shapes.ts` before checking competing
signatures. Check the defining paths of the trait and its type arguments,
including an argument from an inactive module of a common trait. Use the
public home to write the call. Keep genuinely competing methods and
unresolved conditions subject to the usual ambiguity rule. Never
infer support from the spelling of a method. Apply this rule only
to the standard document. Check Unix extensions of Metadata, FileType
and OpenOptions and the absence of competing WASI and Windows methods.

## 6. Native iterator items

Read the associated Item once for an owned implementing type and for a
returned impl Iterator. On an implementing type the consuming sequence
method selects `core::iter::IntoIterator::into_iter` on the owned receiver.
An opaque result already is the iterator. Neither path constructs a value
by calling the name of its type.

Use the result rules for Item, including dependencies and the conversion
of an owned resource. An ordinary item contributes its conversion inside
`iterator(...)`. For `Result<T, E>` put `item-<error mode>(...)` around the
conversion of T inside that iterator and publish failure during execution.
Keep the call's own error and the close result independent. Bind the item
error to the selected call site. Do not deliver a loan without an origin or
flatten a wait into the synchronous step.

Check a plain iterator, an iterator of directory entry results, failure
when opening the directory and failure on a request. Check both the
consuming method and a returned iterator, with and without a close action.

## 7. Native Plain records

Copy alone does not attest the representation. For a complete public
record with unconditional Copy, check the declared storage recursively
under the rules for native value storage. Accept scalars with an exact native
representation, fixed arrays of admitted elements, nested proven records
and checked raw address fields. Do not claim Plain for a stripped layout,
a hidden field, a loan, a reference-counted handle or an element that
needs a representation change. Keep the independent transfer checks.

Publish both Copy and Plain on a proven record. Shared
checks its fields and the programmer's use of the type. Exercise a nested
record, a fixed byte array and a Copy record with private state.

## 8. Implementing type and trait arguments

An implementation listed on a rustdoc item can mention that item only as
an argument. Admit its members and trait evidence on the type named by
the implementation's for field. Compare definition identities, including
through a public re-export. The source and destination of a conversion
are distinct. Do this before testing for overload collisions.

When the trait has type arguments, print the corresponding inference
positions in the qualified member path. Let Rust infer them from the
selected signature. Accept only a nonempty comma-separated list of
underscores here, with no other extension of provider path grammar.
Keep the declaration's argument and return types and the chosen receiver.
Exercise both directions between File and OwnedFd and the conversion
from a UnixStream. An implementation on a different type must supply no
method or capability on the argument type.

## 9. Public aliases, blanket conversions and omitted numbers

A public use of a core primitive alias can have a definition id and
no local definition. In reader/homes.ts keep its canonical target.
In reader/shapes.ts expose the local spelling as an alias of the
target primitive from §3, using the ordinary primitive form. No guess
from the public name. An unresolved or unsupported type is an omission.

Rust supplies ToString to every Display type. On a closed nominal type
with a proven unconditional core::fmt::Display implementation, include
the safe shared method to_string returning an owned String. Check the
owner as in §8 and leave an existing method of that name to normal
method selection. In reader/standard.ts provide the qualified
std::string::ToString call with the ordinary receiver and string
conversions. Keep the loan during the call only. The method can
invoke user code. No inference from the receiver's name.

In reader/overloads.ts and reader/links.ts keep an omitted input's
known value kind even when it has no source spelling. In particular a
128-bit integer competes with numbers, never an array. In
command/describe.ts pass that evidence to the shared omission check.
An unknown shape stays unknown. Never select the nearest width for a
missing type. Check a public target character alias, Display with and
without a colliding method and a conversion with both a fixed array
and a missing wide integer overload. A numeric use still diagnoses
the omission. Exercise the normal reader and the resulting Rust calls.

## 10. By-value inputs with plain copyable storage

A Rust by-value parameter needs only a source read when its exact
representation is Plain and Rust implements Copy. Apply §7 to the
complete closed type. Use the same proof for Self on that owner and
recursively for a fixed array. Direct scalars still travel by value.
Lend the source for the call and copy once into the native argument.
No source ownership, escape, allocation or permission to copy the
source type follows from this conversion. Keep the native empty-array
conversion. A borrowed input remains a loan. Converted elements and
types without both proofs keep their existing passing modes.

In reader/addresses.ts and reader/forms.ts classify the argument
before publishing its mode. In reader/overloads.ts record the call
scope. In emit/adapters/conversion.ts pass a supplied value or copy
the reference at this call. Check a by-value byte array from a nested
field, a public plain Copy record, an opaque Copy record and an input
with a release. Retain both the array and the enclosing record for a
later use and check the ordinary Rust call.

## 11. Standard primitive methods

Rustdoc records the inherent methods of each primitive on its primitive
item, separately from the module with the same name. The std document
also contains inherent implementations absent from core. Keep that
document when following the public std reexport of core::primitive.
Use the public primitive rows and the exact scalar mapping of part 6
§5. A named module or a user-defined type with the same spelling
supplies no such evidence.

In reader/homes.ts bind the primitive item under the primitive
module. In reader/signatures.ts and reader/shapes.ts require a
matching primitive in the implementing type and a public inherent
method. Use the ordinary member checks. The primitive name groups static
operations. All occurrences of Self in their signatures use the scalar
form. In reader/forms.ts and reader/overloads.ts make a receiver
the first explicit argument of the static operation, with its actual
passing mode and the same position in omissions. Use the public
qualified Rust call. No helper, host arithmetic, or per-method list.

Check a unary and a binary floating-point method, distinct widths, the
ordinary module of constants and the platform math functions through
release Cargo. Preserve the ordinary omission rule where a scalar or a
method has no exact form.

## 12. Loans carried by a returned type parameter

The generic and external contracts require the sources of a value result and its
escape facts to agree, even before the arguments of its type are
known. A returned type parameter may carry a loan. Success inside
Result and presence inside Option preserve that parameter. A returned
reference keeps the origin from its own lifetime.

In reader/signatures.ts and reader/forms.ts keep the identity of
the returned parameter at translation. In reader/overloads.ts collect
the direct inputs of that parameter and the borrowed receiver when the
parameter belongs to its owner. Use the same ordered set for the
result annotation and for escapes to the result. State the sources
explicitly when several inputs could supply a loan. A different type
parameter supplies no evidence, even if both close to the same type.
Keep the normal ownership facts. Do not add a runtime loan or a
conversion.

Check an insertion returning an optional previous value. Its receiver
and incoming value can supply the value parameter, its key cannot.
Check the declaration, the facts and a concrete call with different key
and value types. Keep the existing direct return and explicit lifetime
cases.

## 13. Closing a native member

A member can use the parameters of both its function and its declaring
type. In command/links.ts take the two lists of actual arguments from
the checked application. Resolve the owner through its class layout
and external identity. For an automatic import and for a linked
declaration use one operation in reader/native.ts to append the
owner's parameters and arguments after the function's, check each
arity and close the link. Keep the cached template unchanged. Only
function arguments belong to the explicit Rust method argument list.

In reader/forms.ts and reader/overloads.ts retain a parameter
conversion at the result leaf even under Option or an origin annotation.
Include parameters of the declaring type. The conversion is determined
by the argument at that position. A text key therefore reaches Rust as
String and an optional previous text becomes Tsonic text on return.
A scalar stays a scalar.

Check both orders of text and integer in a generic owner, two
applications of one cached member, missing arguments, and a built
application using a concrete member. Keep the temporary loan
restrictions of part 6.

## 14. Read a constant before converting its value

In reader/shapes.ts preserve the result conversion when a Rust
constant or immutable static has a zero-input getter. A direct constant
needs only the constant marker. Otherwise the marker wraps the ordinary
value conversion. A source literal keeps its existing declaration.

In selection/links.ts require the same safe zero-input nonwaiting
constant contract for both forms. In emit/adapters/foreign.ts read the
path as a value once, then apply the contained conversion by the normal
result rules. A static str reference therefore produces String at an owned boundary. Never
call the path or copy the target's value from the reading machine.
Check a native integer and std::env::consts::ARCH through the reader,
including Rust compilation of the platform getter.

## 15. Raw pointer aliases and platform-width elements

In reader/document.ts follow a chain of local aliases without
parameters to a raw pointer. Stop at an unavailable definition, a
parameterized alias, a cycle or a different type. Do not unwrap a
nominal record. Use the same operation for the argument, its pointee,
the alternative forms and their write facts in forms.ts, shapes.ts
and overloads.ts. Choose a projection per occurrence of the type in
the signature. Two inputs naming one alias may require different
forms. Preserve mutability at each pointer level. An output pointer
to a pointer uses the same checked output cell as its direct spelling.
Keep the original Rust symbol and caller premise.

On the admitted 64-bit platforms a raw pointer to usize or isize has
the same element size, alignment and bit representation as a pointer
to uint64 or int64. In addresses.ts and forms.ts allow that storage
for an initialized slice and an explicit pointer. The raw cast is
at the existing boundary. Never allocate an element buffer, change
an address, broaden the borrowed Rust container rules or apply this
rule to a non-integer conversion.

Check the actual Darwin libc reader on sysctlbyname, thread_info,
host_statistics64 and host_processor_info. Check both pointer and
initialized range forms where valid, the nested output cell and the
record/function collisions of kevent and statfs. Keep the Linux
address and variadic cases in the reader tests.

## 16. A standard type in a native signature

A native crate can use a type from the standard library in a public
function signature without re-exporting the type. Use the ordinary
reader's selected public type and the canonical rustdoc identity from
that installation. Visibility of an import in the native file is
irrelevant. Visibility of the defining type remains necessary.

In reader/describe.ts retain the unique public home and exact item
id of a selected standard struct or enum. For a native document
resolve the external rustdoc id through the same canonical path.
Register the home in the imports used by forms.ts. Keep the existing
argument, ownership and conversion rules. An absent, ambiguous or
unresolved home grants nothing. This direct projection applies only
to a closed type without arguments. Do not invent a public path,
match the last name or add an exception for a particular type.

Keep these external dependencies on the native library in
reader/links.ts. In command/links.ts carry the checked class ids
of the written declaration. In reader/native.ts require each
referenced standard dependency of the matched operation to agree
with the imported type before supplying the link. Resolve the same
identity for a written module request in part 7 §11.

Exercise the approved process preparation operation taking a mutable
standard Command from the installed platform package. Check the typed
mutable reference and the call. Reject a declaration with a local
class of the same name. No new native test source is required.

## 17. Bounded inputs of native functions

Read the public Rust item with the same path resolution for a dependency,
an installed file and a file of the application. In reader/forms use
the defining crate and module of the resolved type. Bind the region, ownership and callable mode of each input through its closed contract, counting the receiver. Keep the lifetime of a borrowed value tied to its native owner. Preserve the scope of a job through registration and join. The worker and refusal path take the same environment on mutually exclusive routes.

The reader describes the ABI. The shared supplier relation tracks callbacks across parameters, returns and captured fields. Use the actual checked position and invocation permission, including the receiver and fresh job conventions in [part 5](05-tasks-and-threads.md#16-consuming-calls-threads-and-pooled-jobs). A function at a second position keeps its own contract. Apply the same conversions to a direct method and an alias. A missing grant, native mismatch or loan without a source gives the corresponding finding at the use.

Check a retained region, multiple supplier paths, a refusal after preparation, an uncalled callback with an end duty, a recursive loan, and an unrelated method of the same spelling. Verify that the accepted worker retains its environment only through the join.

## 18. Native bindings of a public forward

A native file can export a runtime struct under a new name. Follow the public use to the unique public home of the
definition through the application's runtime dependency (§3). Keep the class and member shapes from that home.
A native binding at the forwarding file has its own file and spelling, and points to the existing checked link.
Neither the alias nor an identical leaf name gives a second definition or a new implementation.

Select an inherent method or a uniquely resolved public trait method. Preserve the full Rust qualification of the
latter. A competing method cannot supply a binding merely by being listed first. Private uses expose no bindings.
For example, `pub use tsonic_runtime::Unknown as Handle` exposes the same owner with the selected Clone method.
A private use or a second struct spelling without that implementation cannot provide the same link.

## Names in a compared signature

The types of a bound function are compared by the name of the type at its definition. A public path can end in another
name: `pub use tsonic_runtime::Unknown as Handle` gives the path `Handle` and the type `Unknown`. The link keeps both.

The standard library is documented by the installed `rustdoc` too. A missing tool is therefore named by RUST_VERSION for
every crate, the standard library included.

A Rust associated function projected as a constructor has no result annotation in the declaration. Its inputs initialize the instance. Open parameters shared with Self do not by themselves establish result loans on that signature. A method or free function returning Self retains its explicit result and its providers.

A borrowed result anchored in a Copy receiver requires an authored handle contract. Reject automatic projection while still building the complete native binding for an explicit declaration, including the result conversion and generic parameter table.
