# 14. What a target tells the checker

[Design index](README.md) · [Modules and targets](13-modules.md) · [External declarations](../../../../../docs/language/BOUNDARIES.md) · [Ownership](../../../../../docs/language/OWNERSHIP.md)

Every library reader supplies the same contract. [Section 11](#11-what-is-built-and-what-a-target-needs) describes the boundary between shared checks and each reader. See [target coverage](../../../../../docs/handbook/reference/targets.md#which-features-can-i-use).

A program uses a library of a platform that has no Tsonic source. The target reads the library and tells the checker everything that the checker needs. This part says what that is, for .NET, Rust, Mojo and JavaScript, in one form. It is about what the checker has to know. For building and connecting, the [second condition](../../HLD.md#second-condition-the-tools-of-the-platform-build) of the design holds.

## 1. Principles

1. **Complete.** What a target has to tell follows from the checker and not from the platforms: every question that a stage asks about a declaration has a place in the answer (section 3). A new rule of the language that asks a new question adds a row there first.
2. **Proved or left out.** Some questions have a careful value that only forbids more. For the others silence is not an answer: the platform or the author has to state it, or the declaration is left out with a reason (section 4).
3. **Evidence.** A library name alone never gives better facts. Section 6 names the evidence allowed for specific releases of platform libraries.
4. **The forms are made for the library of the platform.** What it needs has a form in section 7. A package that needs another one is reached through a native file, and no form is added for it.
5. **One contract, one checker.** Text, facts and careful values become one closed contract for each operation. All stages read this contract. Conformance, overloads and instances use the mechanisms that exist for code of the program.
6. **A description is a claim, like every external declaration.** The checker proves the program against it. It cannot prove that a library does what its types say.

## 2. The interface

Each target reader sets and enforces its own fixed resource limits for inspecting declarations.
The shared request carries no reader budget.

    find(name, from)      -> Found(library) | Missing(reason)
    describe(request)     -> answer

    request
        uses       list of (library, exports)       everything that the program imports from this target
        members    list of names                    every name that stands behind a point in the sources
        profile    target, platform, options that change a type or its size

    answer
        modules    list of described modules, also those that only a type refers to
            identity       the installed library: place, version, content; and the native module
            declarations   list of (id, native name, Tsonic text), members inside their class
            facts          list of (id, subject, fact)
            links          list of (id, link), for the backend only
            omitted        list of (id, name, what is known of the inputs, reason)

- Members have ids of their own, inside the entry of their class. If one native function becomes several forms, for example `f()` and `f(x)` for an optional input, each form has its own id that names the form.
- An **id** is made by the target from the native identity: library, module, owner, name and native signature. It does not depend on what else is described. The compiler compares ids and does not read them.
- A **subject** is the part of a declaration that a fact is about: the whole, the receiver, an input, a type parameter, the result. Two `mut` inputs have two rows.
- A function with a body or a class of the program is no description. It is IN10 with the field `declaration`.
- The text of a module is the list of its declarations. The compiler puts it together and so knows the place of each id. It needs no second parser.
- A row that is double, that names an unknown id, or that contradicts another row is IN10. For `whole` and `receiver`, check position zero before comparing statements. No second position can hide a contradiction.
- A **link** is for the backend: the exact native function, how it is called (function, method, constructor, reading, writing), the native type of each input and of the result, how each is converted, and how an error arrives. The compiler does not get it. `Program` has the id of the operation, and the backend finds the link by it ([interface](11-interface.md)).

**Identity of a library** is the installed instance and not its name. If `a` uses `p` 1 and `b` uses `p` 2, these are two libraries with different types. The output has to load the right one for each. A target that cannot guarantee this for its output refuses the program.

**One home for a type.** A type belongs to the module that defines it. Another name for it is a re-export. So the `Stream` of `"System.IO"` and the one in a signature of `"System.Net.Http"` are the same type.

**Only what is used.** The answer contains the exports in `uses`, their members with a name in `members`, and the types in the signatures of these. What a program does not spell can still matter, so the following is always complete:
- all overloads of a name, as a description or as an omission
- all constructors of a class that is used as a value
- interfaces with all requirements, and the interfaces that a described class satisfies
- facts about a type as a whole, such as threads, release and what it contains. They cover all of its members, described or not.

A test compares the selected with the full description: the same program has the same result, and a new line with an unrelated `.name` changes nothing.

`find` gives a library of the platform. It never gives Tsonic sources: a package with these is installed and found by the compiler before the target is asked (part 13, section 6).

## 3. Every question of the checker

| Stage | Question | Answer |
| --- | --- | --- |
| names | is a name a type, a value, a module, static, a constructor, hidden, omitted or absent | text, omissions |
| names | the same type under another name | text: re-export |
| types | type parameters, static parameters, bounds, [defaults](../../../../../docs/language/GENERICS.md#default-types). The types of a [numeric bound](../../../../../docs/language/GENERICS.md#bounds-of-numeric-types) are written in their fixed order. | text |
| types | visible fields; which can be written; exact numeric type; absence | text |
| types | value of a constant | text |
| types | **category**: value, owner, handle | fact `category` |
| types | capability to copy | text, with the rules of section 5 |
| types | what it contains: values of `T`, loans | text: private fields |
| signatures | receiver and access of each input | text |
| signatures | what a result depends on, and by which path | text: origins |
| signatures | **where a loan can go**: only this call, the result, another input, a place that stays | fact `escapes` |
| signatures | overloads, and which exact native function each one is | text; the id of each |
| signatures | can an interface be a value or only a bound; which function supplies each requirement | text of the whole interface. The supplier is the method with the name of the requirement, as in every class. |
| typing | what has changed after success and after an error | fact `writes` |
| typing | can it end normally | fact `ends` |
| typing | can it be used as a function value; which condition has to be acknowledged | fact `requires` |
| verify | can it fail | fact `fails` |
| verify | is an input kept | fact `keeps` |
| verify | release: does the platform do it, or must the value be finished | category and fact `release` |
| verify | which types a `T` can be | text: bounds; fact `takes` |
| verify | when, on which thread and at the same time as what a function is called | fact `calls` |
| verify | what happens to an error of that function | fact `accepts` |
| verify | can the operation reenter the program or repeat a callback | assume both after admission, even with `reenters no` or without `repeated` |
| verify | can a value change thread or be shared, with all other handles of the same object in mind | facts `sendable`, `shareable` |
| verify | on which thread a call is allowed | fact `thread` |
| verify | does it end a duty, or make a loan invalid | `owned` inputs and `mut` in the text |
| verify | asynchronous: what happens at the call, later, and at the close | `fails`, `failslater`, `failsclose` in [part 9](09-concurrency.md#8-external-operations) |
| evaluate | can it run in the compiler | only constants from a library. Compiler `ast` operations follow [part 7](07-evaluation.md) |
| instances | the same for a closed type, receiver, type arguments and static arguments | the contract with the arguments put in; the key contains them |
| messages | name that the programmer knows | native name |

## 4. Facts

Preserve the receiver separately from numbered inputs through verification. Apply the declared normal and failure writes, retention and invocation effects to the designated place at the applicable cut. Missing required facts reject admission.

> **Proposed extension.** An outside class may use explicitly declared program value fields when the program proves both Plain layout and implicit copy. Such a field has no owned resource or loan and can be copied independently by the target.

**Runtime operations.** Any library can bind a declaration without a body by stating `"runtime": "task.suspend"`, for example, in its `native` marker. The interface supplies the same text with `stateFact(project, id, "whole", 0, "runtime", "task.suspend")`. Use the closed set in [part 16 §5](16-our-libraries.md#5-common-source). The operation identifies the runtime behavior. The source name identifies the declaration only. A package name, prefix, path, instance or choice of local name supplies no fact.

Admit a known key once on its permitted declaration kind. Reject an unknown key or malformed fact at input (IN10). Check the complete contract against the role before publishing it. Include the order, kind and bounds of parameters, the receiver, inputs and result, modes, origins, ownership, writes, retention, calls, failure on all exits, thread, reentry and any required unsafe condition. Check nominal roles and each application after substitution. Reject a contradictory declaration with EXTERNAL02 and an invalid application with LINK10. Never accept a weaker precondition or silently substitute a different operation. Require ordinary unsafe acknowledgement at every use that needs it.

Keep the checked role with the declaration and the closed external use in Program. Writers consume that role and its checked type arguments. They do not rediscover it. Two libraries may declare one operation under different names. This does not equate their nominal types. Declaring the same spelling without the fact gives no runtime binding. A target without the operation reports the missing capability at the use. Ordinary external descriptions and the selection of source bodies for generated requests under [part 24](24-native-targets.md#runtime-providers) remain distinct.

### Foreign calls

**Executor input.** A host operation can declare `executor: "caller"`
or receive `stateFact(project, id, "whole", 0, "executor", "caller")`.
The checked external effects carry `needsExecutor`. It adds one hidden
executor argument after selection, even for an operation with no explicit
inputs. Match this ABI exactly on an authored binding and its provider.
Reject other values, repeated declarations, device calls, raw foreign
symbols and placement on a class, receiver or input. The executor is
independent of the declared calling thread and of task creation.

On an owned once-only `() => void` callback input, the checked
`ParameterRule.executor` is null for ordinary calls. `executor: "receiver"`
sets `fresh` to false and requires a read receiver, synchronous entry,
no retention and failure passed to the caller. Its declaring external
class identifies the executor. `executor: "fresh"` sets `fresh` to true
and requires a transferable job retained for one later foreign call
with native failure handling. Require the same convention on the source
and its provider. Neither callback demands an executor from the submitter.
Keep ordinary call and release edges, including rejection.
See [the calling convention](program/writers.md#entry-and-executor).

**Same-executor suspension.** For [`task.suspend`](09-concurrency.md#a-completion-on-the-same-executor) admit either exact signature. All inputs are owned. Registration has `keeps: false` and calls only during entry. Detach has `keeps: true` and calls later. The optional third callback has `keeps: true`, calls later and repeatedly, never overlapping or foreign. Each has `accepts: "native"`. Require the program thread, no caller condition, reentry, and the failure channels for entry, later execution and close. Both overloads use the same role. Resolve by the declared signature.

**One contract.** Keep one typed external operation per resolved declaration and application. Source directives and platform readers supply the same typed evidence. Shared signature checking owns the relationship between inputs, count slots, writes, escapes, failures and result loans. It publishes one contract for the checker and writers. Resolve the implementation separately. A writer verifies the actual ABI, layout, availability, symbol and machine-level lifetime proof against that contract. Neither the implementation language nor the source of the evidence affects admission. A runtime role can require a particular checked target capability. It cannot name a third foreign implementation or bypass this check.

**Byte ranges.** On an input range `byteCount` names a distinct input slot, starting at zero, containing the exact unsigned byte extent. In the initial byte form require `Slice<uint8>` or `mut<Slice<uint8>>` and a read uint64 count. The interface gives the index as canonical decimal text on that range input. Check slot bounds, type, access, origin, write outcomes and non-retention for every link. Check equality to the actual span extent and representability in the native count type before the call. An input range occupies one pointer argument in a pointer ABI. A slice-aware native file can accept the slice itself. Neither form changes the meaning of the count. A single record needs its checked layout and one-object extent. Neither a scalar nor a record can acquire an arbitrary byte count by this fact. The caller acknowledges residual conditions explicitly.


Any library can describe these operations. Use an ordinary typed declaration and its rules, including the existing modes, `requires`, `escapes`, `keeps`, `writes`, `calls`, `accepts`, thread and failure facts. A platform reader proves the ABI and the link against the selected target. Where a native type needs projection, its description identifies the exact native type, direction, extent source and unit, initialized part on each exit, nullability and lifetime. Refer to slots by position. No implicit conversion inferred from an argument name. Require `unsafe` at each call with a residual condition regardless of the caller. Distinguish what the compiler verifies from the [native premise](#native-projections) the caller acknowledges. Missing compiler evidence makes the operation unavailable with its reason. A contradictory statement is an error.

The table is the shared contract for Rust crates and extern "C", C# .NET and P/Invoke, and Mojo modules and external_call. A cell describes a required projection, not a claim that a particular binding already exists. A platform without the specified proof has no form for that case. Each writer documents its supported layouts, links and limitations in its design. A project restriction on which native facilities a library may use is independent of this language contract.

| Native form | Tsonic declaration and required facts | Rust | C# | Mojo | Refuse when |
| --- | --- | --- | --- | --- | --- |
| Numbers and booleans | Exact scalar domain, width, signedness, valid encodings and checked result conversion | Crate scalar or exact ABI scalar | Managed scalar or explicitly marshalled ABI scalar | Module scalar or exact ABI scalar | Narrowing, invalid bit patterns or an unspecified Boolean representation |
| Read pointer | Borrow an initialized T or Slice<T>, bound its readable extent and retention | Shared loan or checked const pointer | Readonly reference or pinned input | Borrow or scoped read pointer | Aliased concurrent writes, dangling or insufficient storage |
| Write pointer | mut<T> or mut<Slice<T>>, exclusive access, initialized extent and writes on each exit | Exclusive loan or scoped output | out or pinned output | Exclusive output | Any exposed element may be invalid or unwritten |
| Read and write pointer | Same mutable forms, initialized input and both write outcomes | Mutable loan | ref or pinned update | Mutable borrow | Overlap with another live access or unknown writes |
| Nullable pointer | T or range with a null alternative, explicit null meaning and permitted counts | Option or checked null | Nullable reference or explicit null pointer | Optional value or checked null | Null is ambiguous with an empty range or an invalid address |
| Buffer and count | Slice<T> or mutable slice, count slot, bytes or elements, capacity, actual count and access duration | Bounded slice projection | Stable pinned or copied range | Bounded span | Overflow, count beyond available extent, movement or retained borrow |
| Record by value | Closed value with checked fields, layout, alignment, padding and transfer rules | Verified crate type or ABI layout | Managed value or specified interop layout | Verified value layout | Hidden owner, incompatible layout or unsupported field |
| Record by pointer | Loan of exactly one such record with direction and writes | Scoped reference | in, ref or out | Borrow or exclusive reference | No valid aligned record through the call |
| Result through output | Explicit mutable output or checked lifted result. State success condition, initialized fields on each exit and cleanup | Check before exposing initialized storage | Check out values and marshal cleanup | Check output before load | A partial result could be observed or leaked |
| Terminated text | string with encoding, terminator, embedded-zero policy, ownership and lifetime | Checked CString or bounded CStr | Explicit encoding and bounded lifetime | Encoded terminated storage | Interior zero, no bounded terminator, invalid encoding or unproved lifetime |
| Borrowed pointer result | borrow or mut result with exact origin, bounds, permissions and optional absence | Loan tied to owner | Stable owner with scoped loan | Borrow tied to owner | Result outlives storage, aliases exclusive access or escapes a scratch projection |
| Owned pointer result | External owner with unique acquisition, nullable failure and exact release binding | Owned wrapper | Managed resource owner | Owning wrapper | No defined release on all exits, mismatched allocator or double adoption |
| Constant or static | Exact typed constant, copied observation or guarded access. State mutability, initialization and thread constraints | const, checked static access | Constant or static member | Constant or module value | Mutable storage treated as constant or exposed without synchronization |
| Variable argument count | One checked fixed call shape per use. Specify selector, promoted argument types, ABI and count | Exact promoted call where supported | Fixed interop signature where ABI-equivalent | Fixed call shape where supported | No general unchecked ellipsis. Refuse an open, fcntl or ioctl shape without proof for its selector and arguments |
| Callback | Typed function, modes, call times, repetition, overlap, thread, failure route, retention and final revocation | Exact function ABI and live context | Rooted delegate or function pointer | Supported function ABI and context | No lifetime or failure boundary, unproved transfer or unwind across ABI |
| Error number | State the failing predicate, code source, mapping and preservation on cleanup | Capture OS error immediately | Capture the documented last-error result or original exception | Read the documented status immediately | Later calls can overwrite the code, or success is confused with failure |

The writer validates inputs before entering native code and validates outputs before making them visible. On failure first capture the original status, then clean up initialized results and borrowed projections under [part 8](08-failure.md). Do not retry an operation to recover a result. Raw interop does not bypass part 3 or transfer an untracked reference. These rules apply equally to the same signature in an application and an installed package.

### Native source imports

Use one reader for an [explicit relative import](13-modules.md#7-collecting) and an installed platform module. Read the public declarations available from that file in its own compilation context. Use the same module, overload, namespace, build settings, dependencies and target for inspection and linking. Identify a declaration by its actual native owner and item, including the overload. Refer to it once across aliases and re-exports. Record all inputs to inspection for invalidation. Never run an application entry for inspection.

A native file needs no Tsonic attribute, comment, namespace, name or function shape. An invalid compilation unit fails at the import. Retain an unsupported public declaration as an omission with its reason at the requested name or use. Other declarations remain available. Use the same safety, ownership and failure checks as for an installed import. An unproved condition requires acknowledgement. A shape with no sound representation remains unavailable.

| File | Evidence |
| --- | --- |
| `.cs` | Read the compiler's symbols and metadata for the project sources with the selected references. Use compiler memory safety rules when available, respecting `RequiresUnsafe`. Otherwise compile project sources without unsafe enabled and retain a condition for the operations covered by the C# reader's exclusions, including `DllImport` and `LibraryImport`. Keep the existing guarantees for an arbitrary referenced assembly. |
| `.rs` | Use Rustdoc with the actual crate context, edition, configuration, visibility and dependencies. A safe function with safe conversions needs no acknowledgement. An unsafe call or raw memory conversion retains its obligation. Determine loop demand from checked operations, never a documentation comment. |
| `.mojo` | Use `mojo doc` in the owning module context. Read argument conventions, constraints and `raises`. Preserve the condition when safety or retention is unproved. |
| `.js` | Read the adjacent ordinary `.d.ts` and link the named JavaScript file. A `.ts` file is Tsonic source. |

**Installed imports.** Request a platform operation by its ordinary import, including an alias where a local spelling would conflict. Only a finished binary takes `foreign` with exactly `archive` and `symbol`. Reject `module` and `name` and any combination with a runtime role.

**Thread and acknowledgement.** For source and installed imports of .NET or Rust, state `thread=any` only where the platform or the native compiler establishes that fact. Keep a known restriction. Without thread evidence refuse direct use. An independently bound source declaration supplies its own thread contract under the binding rule below. This fact governs where the call can start. It grants no transfer or sharing of the receiver, arguments, captures or result. Check each crossing, loan lifetime and callback under [part 9](09-concurrency.md). Include the calling thread and every documented condition in the obligation of an unsafe call. A function bound by its safety documentation to the initializing thread cannot be called elsewhere merely because its values transfer. For Mojo, use the pinned standard library evidence for pure scalar `std.math` operations on any thread. Keep `std.os` on the program thread. Preserve possible reentry when the native reader cannot exclude it.

### Binding a native declaration

A declaration may bind a public native export by ordinary import.
`binds` is a name reference, the only nonliteral field of the native
record. Resolve it in the enclosing module, never by guessing a sibling.

```ts
import { attr, native } from "lang:attributes";
import { readCount as readNative } from "./counts.rs";

attr(native({ binds: readNative, thread: "any", requires: "nothing" }));
export declare function count(): uint32;
```

Require a named import from a native source, selected by declaration
identity. A free function may instead select a public static method
directly on an imported class, as in `binds: Threads.scope`. Resolve
`Threads` by the same rule and select one compatible direct static
overload. An instance member, a computed lookup or a path through another
member does not meet this rule. Aliasing changes no identity. Require a single compatible
native declaration. The reader supplies the provider identity, ABI and
native signature. The author supplies a contract for a distinct source
declaration. The original import remains unchanged. Never fill a hole
in a reader contract or combine claims of the two declarations.

An omitted reader fact is unknown. In particular, absence of `thread`
or `requires` on an ordinary described function leaves its direct use
unavailable (LINK10), even after a source declaration binds to it.
The source declaration supplies its own call contract. Compare that
contract with the facts actually stated by the reader. Conservative
defaults for a direct call are not evidence against the binding.
For example, a reader that proves only `size(): uint32` permits a
binding for any thread. A reader that states the program thread rules
out that binding. The ABI, native identity, bounded input modes and
other required signature evidence must still match. A missing fact
cannot justify a runtime role or a foreign link.

Check declaration kind, generic parameters, modes, argument order, result,
origin obligations, native type identities and any mandatory provider
conditions. A claim cannot waive a reader requirement or override a
known failure, retention or thread restriction. Check an imported class
before matching a constructor or member to a direct declaration under
that native owner by name and compatible overload signature. Translate
the paired nominal types during comparison. Refuse a missing, omitted,
ambiguous or incompatible export, a second provider, a method with a
separate conflicting owner, or a bind on a checked body (EXTERNAL02).
An ill-formed name expression is ATTR03. An ordinary direct use of an
import needs no binding declaration.

Keep the reader's stable link id for program selection and linking. Retain
the source declaration's own identity, signature, subject spans and rules
for checking. Choose one route to implementation per declaration among
a source binding, a checked runtime role and a binary archive. A provider
cannot interpret a module name as a role.

A well-formed authored external with no selected provider is unavailable
on that target. Check its declaration normally. At a reached use report
the missing provider at the actual use with the declaration as related
evidence. Do not reject an unused declaration, infer a companion or
supply a fallback implementation. Keep checked code, described operations,
runtime roles, archive bindings and device provisions on their own paths.

### Linking a symbol from an archive

Give an export name and one [package archive key](13-modules.md#4-the-file-of-a-module). An example for `declare function copyBytes(input: Slice<uint8>, size: uint64, output: mut<Slice<uint8>>, capacity: uint64): uint32` follows.

```json
{
    "foreign": {"archive": "math", "symbol": "copy_bytes"},
    "thread": "any", "fails": false, "reenters": false,
    "requires": {"text": "Supply disjoint stable ranges and their exact byte counts for this call."},
    "inputs": [
        {"escapes": "no", "byteCount": 1}, {},
        {"escapes": "no", "writes": ["contents", "none"], "byteCount": 3}, {}
    ]
}
```

- Submit the archive key and exact symbol through the ordinary facts interface. No archive paths repeat on operations. There is one supported calling convention, so the author need not select an ABI. Do not accept shell fragments or search paths. Reject an unbound archive key. Keep package identity when two versions have the same spelling. See [part 21](../../../../../cli/command/design/21-command.md#6-collecting) for the common archive check.
- Require an explicit `thread` of `program` or `any` on an archive entry. Preserve it on the checked operation. A program-thread entry is valid on that thread. A worker reaching it directly, through a method or through cleanup fails the part 9 proof with SEND01. Reject affinity to an input at the declaration (EXTERNAL02). This choice grants no permission to call without the independent unsafe acknowledgement.
- For the initial archive ABI use the system C calling convention with an exact nonempty ASCII identifier, fixed-width 8, 16, 32 or 64 bit integers, float32 and float64, the [byte ranges above](#foreign-calls), and a scalar or void result. Keep declared argument order. No type parameters, receiver, callbacks, unwinding, retention or reentry. Require explicit unsafe acknowledgement. Rust, C# and Mojo consume this same contract for archives from any producing language. JavaScript diagnoses a selected archive at its use with the missing capability. An ordinary native file remains available on that target.
- A read slice supplies initialized bytes. A mutable slice supplies exclusive initialized bytes and permits content writes only. The count is capacity, including for an empty range with no required address. Never construct a native reference to invalid or uninitialized memory. Retain no pin or address after return. A nonthrowing call returns its declared result normally. If it represents a status, ordinary library code checks the status and the complete initialized payload extent before use. The compiler knows no status scheme, ticket, generator or producing language.
- Place the verified link and per-input count references on the external contract. Use the resolved declaration and these facts in each writer. Do not select an implementation by package name or derive a symbol from source spelling. Reject incomplete, contradictory or unsupported projections before emission.

**Proof of equal treatment.** Use an archive built from a handwritten C function and one emitted by an independent library tool. For the same signature and row require the same shared range checks and selected operation shape. Only link identity may differ. Compare actual calls, committed writes and failures on Rust, C# and Mojo, including missing symbols, wrong architecture, short capacity, empty buffers and overlapping mutable input. Run the corresponding native-file and platform-import cases. Check JavaScript's refusal at use and a successful native-file implementation. A changed package, prefix or path confers no capability.

### Constructing a failure

Any library may bind the following operation. All four inputs are read only for the call.

```ts
export declare function raise(kind: uint32 | null, code: int32 | string | null, message: string, place: string): never;
```

```json
{
    "runtime": "failure.host", "thread": "any", "fails": true, "ends": false,
    "reenters": false, "requires": "nothing",
    "inputs": [{"escapes": "no"}, {"escapes": "no"}, {"escapes": "no"}, {"escapes": "no"}]
}
```

The kind is the ordinal in the single checked host kind description for this build. Validate before construction. A null kind with a null code means no detail. An explicit Other remains a host detail. Preserve a present zero or empty string. A code without a kind or an invalid ordinal is a boundary error, never a guessed kind. Construct the original error report with `offered` false, the given message and place and the exact optional detail. Raise it by the ordinary failure route of part 8. Preserve it through rethrow and task delivery. The caller need not import the implementation of the report or parse a message.

### Reading failure detail

The library projects the optional detail from its ordinary error payload.
The projection borrows the carrier and returns the preserved detail or
absence. It cannot claim the failure or replace its identity.

### Offering a failure

Bind `declare function claim(error: mut<Error>): boolean` to `failure.claim`. Require one mutable input with `escapes: "no"`, `writes: ["contents", "none"]`, a Boolean value result, `thread: "any"`, `requires: "nothing"` and both `fails` and `reenters` false. The caller has exclusive access to the caught report. Return false if already offered. Otherwise set its offered mark and return true. Keep the very same error, its origin, message and detail. Do not dispatch a listener in this operation. The [executor](09-concurrency.md#listener-errors-and-microtasks) lends the marked report for reading after the exclusive call ends.

### Damaged installation

A provider detecting an impossible result stops before observing it.
Use a terminal native call with a diagnostic. No catchable replacement
value and no compiler runtime role are involved.

### Native projections

**Native pointer arguments.** For a native address supplied only for the call, project an initialized record as a loan of that record and an initialized range as a loan of `Slice<T>`. Use `mut<T>` or `mut<Slice<T>>` for a write. A byte range uses uint8. The reader checks the selected ABI, pointee layout and direction. It supplies the ordinary parameter mode, nonescape and writes on both outcomes, with a residual condition requiring `unsafe`. The caller writes, for example, `unsafe(() => clock_gettime(id, time))` with an initialized mutable timespec. A range can be passed as `unsafe(() => read(fd, bytes, count))`. Neither form needs a pointer expression, extra proof file or table of obligations.

- The compiler checks initialization, loan conflicts, mode, storage lifetime through the call and release on both exits. The writer must preserve address stability, alignment, capacity and the identity of the lent storage. Keep the original order of evaluation. Pass the actual record or range. End the loan at return, including failure. Do not write back from a detached copy. Reject a missing loan origin, unrepresentable layout, escaping projection or invalid alias even inside `unsafe`.
- The caller answers for the native operation's premise, including that it respects this access and duration, interprets the count in the stated units, accepts the supplied extent and empty range, retains no address and leaves valid values on every return. This acknowledgement supplies no ownership privilege. The caller checks status and actual lengths before using output. Where an operation specifies a checked count such as [the archive byte count](#foreign-calls), still perform that check. Use a checked terminated text representation where required, such as a Rust `std::ffi::CString` that rejects interior zeros.
- A retained pointer, uninitialized output, owner transfer or a result pointing into scratch storage is outside this projection. Apply the separate lifetime, validity and release rules for that form. A platform operation that cannot satisfy the call-only contract cannot use the short form.

**Raw alternative at a call.** When a native input is a raw pointer to a known Plain type `T`, the reader can also represent that input as the [checked source type](11-interface.md#3-input) `Pointer<T>`. Supply both forms when the loan above and the raw address are valid. Use ordinary overloads with distinct declaration ids for the supported combinations of inputs and the same native symbol. Derive them from the signature and the native contract, without a per-function rule or an implicit conversion. Resolve the ordinary argument types before emission. Preserve the required thread evidence, call conditions, result, failure and other parameters. Use the raw alternative only where no required check, such as a checked byte count, loses its evidence.

Read the pointer value without retaining the parameter. A write through the address changes the pointee, never the pointer value. Preserve native direction. Pass the address unchanged, with no load, shorter temporary or write back. For example, `unsafe(() => bind(socket, address.cast<sockaddr>(), length))` supplies the address of wider storage with its actual byte count. The caller answers for the live stationary allocation through the call, exact accessible byte capacity, alignment, representation, access rights, lack of conflicts, no retention and valid contents on each exit. These are obligations even when the same address also occurs in another argument. The ordinary loan form keeps all static checks. No address can stand for a tracked loan result.

### Native value storage

A platform reader can attest a native record has no hidden owner, cleanup or reference state and can be copied by value. Describe a complete such record as a value implementing `Copy, Plain` only if every field is checked plain storage or a raw address. Nested native values must independently satisfy their own claims. Require owned fields and reject hooks, a library owner, loans and arbitrary handles. A statement for an ordinary source declaration cannot attest the hidden layout. Preserve the separate device rules. The reader must omit the claim if it cannot establish the full native representation.

A fixed array in an external class is checked like its element at every dimension, for both admission and the copy and Plain claims. For example `sin_zero: uint8[8]` needs one check of `uint8`. Do not extend this to a growable collection. Bind the existing pointer class through [the role of the source type](11-interface.md#3-input) even when a public name re-exports it.

**Raw addresses in fields, results and outputs.** For every library, represent a native `*mut T` or `*const T` held in a field or returned as an address by the existing [Pointer operations](16-our-libraries.md#5-common-source). The type is `Pointer<T>` for an established non-null address and `Pointer<T> | null` otherwise. A null address is the absent value. A native output `*mut *mut T` takes an initialized `mut<Pointer<T> | null>` slot under the call-only rule above. Apply the actual writes on each exit. Keep the pointee type, native layout and const restrictions. A raw address carries no loan, lifetime, extent, ownership transfer or right to write. Never infer one from an adjacent input or an output position.

Holding, passing on or copying the address does not touch its target. The existing `unsafe` requirement applies at each dereference, write or address displacement. After excluding absence, for example, `const name: Pointer<int8> = unsafe(() => found.read()).pw_name;` reads a record with a non-null name field. A nullable field also needs its own absence test before access. The author answers for the live allocation, provenance, alignment, initialization, bounds, permitted access and absence of conflicts. An address from a const pointer does not permit writing. Retain the [Plain](05-generics.md#open-ownership) requirement for typed access. Never use the address to evade an owner, loan or release duty. For a record pointing into a separate buffer, keep that buffer live and stationary through the last access. A scan for a terminator needs a valid range.

The [change of element type](target-access/30-memory.md) uses the checked `pointer.cast` operation. It preserves the native address including null. Emit a typed raw pointer cast in Rust (`p.cast::<U>()`), a pointer bitcast in Mojo and the corresponding pointer conversion in C#. Preserve provenance and const restrictions. Never materialize a pointee, a shorter temporary, a reference or an integer round trip. A pointer conversion supplies no proof for a loan parameter or the byte length of a foreign call.

Rust and Mojo use the corresponding typed pointer representation. C# carries a foreign address as `nint` at the foreign boundary only. Preserve null and the exact pointer width. Emit no unsafe C# for that conversion or managed interior address that can move. Apply the separate [raw storage operations](target-access/30-memory.md) only when selected. Refuse a binding that cannot maintain these requirements. Use the ordinary loan or owned wrapper instead when the native result has an established borrowed or owned contract.

**Addresses in call-local records.** Apply the same division at every record field and array element. Keep backing loans through the entire call, checking overlapping writes across all fields. For example, keep each terminated string live through a spawn call, including the outer vector with its final null. For a message header keep the vector of buffers and the aligned control storage live with it. The caller is responsible for correct lengths, terminators and interpreting the returned extents within capacity. Construct native projections only for the duration of that call.

**Endpoint payloads.** Adoption moves one native nominal value or one member of a closed union of native nominal values. The file projection borrows that same payload type from the lease. The target proves equality to the complete set of platform payloads, including any generated service token. Reject a missing, additional or substituted arm and a mismatched endpoint identity. Use ordinary narrowing for a union. A service token has no synthetic descriptor.

A pointer returned into scratch storage remains tied to its loan. Validate its extent and alignment against live initialized storage before reading it. Read and copy the required fields inside the same unsafe arrow. No pointer, reference or dependent value may outlive the loan. The projection must leave all visible Tsonic values valid on failure too. Reject an unproved projection. Each target reader and writer owns its native layout proof.

**Identity supplied by the reader.** On the type head of a described class the reader can state `fact(id, "whole", 0, "nativeError", "yes")`. The reader must establish the platform identity first. Check the normal class contract as well. Reject this fact on ordinary source, members, operations, device types and types with a runtime role. A class with a required explicit finish cannot be handed to a total conversion. Source cannot assert this platform identity. Accept a closed nominal instance, including through an alias. A union, a bound or a matching structure is insufficient.

**Native errors.** A target reader can identify a native error type by its resolved platform identity. Throwing that value has the same failure and cleanup semantics as a failing described call. Preserve the original message, kind and native code in the failure report. For example, accept a genuine Rust `std::io::Error` or a .NET exception on its respective target. A similar class name or structure supplies no evidence. For a Rust operation reporting failure through errno, capture `std::io::Error::last_os_error()` immediately on the checked failure branch before allocation, cleanup or another call.

### Operation facts

**With a careful value.** If a target says nothing, this holds. It only forbids more. A value is an upper bound: `fails yes` means that it may fail, `calls later` that it may be called later or never. It never allows something: that a library may release a value is no proof that a duty was done.

| Fact | Values | Careful value |
| --- | --- | --- |
| `fails` | `no` or `yes` at entry | yes |
| `ends` | `yes` when the result permits normal completion, `no` for `never` | follow the result after substitution |
| `failslater` | `no` or `yes` for execution of returned work | yes when applicable |
| `failsclose` | `no` or `yes` for closing returned work | yes when applicable |
| `writes` | after success, after an error: `none`, `contents`, `replace` | For a `mut` input use `contents` for a slice and `replace` otherwise, on each exit that exists. For other inputs use `none`. |
| `keeps` | `no`, `yes`, for an input that is owned or copied | yes |
| `calls` | during the call; later; how often; same or any thread; overlapping, also with itself | all of them: at once and later, often, on any thread, overlapping |
| `callsThroughResult` | `"none"` for the whole operation, as defined in section 9 | no assurance |
| `accepts` | an error of the function that is passed: `no`; `native`: the platform handles it in some way, and it can be lost; `kernel`: prepare a [device function](25-kernels.md); `passes`: it comes out of this operation | no: the function must not fail |
| `reenters` | `no`, `yes` | yes |
| `sendable`, `shareable` | `no`, `yes`, `if`: its fields and type arguments decide, as for a class of the program | no |
| `equality` of a value | `yes` when the reader proves native equality for every value of this exact nominal type (section 5) | no |
| `identity` of a handle | `yes`: every copy of the handle names the same object, so `===` compares objects; `no` | no |
| `takes` of a type parameter | `plain`: numbers, truth values, texts, handles, functions and values made of these; `any`: every type whose values nobody has to finish. The library moves each value and releases it once, as its owner. | `plain` |

`fails` concerns entry alone. `failslater` and `failsclose` apply separately when the result is or carries a task, sequence or asynchronous sequence. Stating either for a declaration whose result cannot carry work is IN10. When a type argument decides this, keep the possible effects until substitution. A result without work has both effects false. In `native` the three facts take booleans. For `tick` in part 0, `{ "fails": false, "failsclose": false }` leaves later failure possible.

**Reentry and repetition.** Check their form at admission. A [kernel input](25-kernels.md) requires `during` and `repeated`. The single owned foreign input in section 9 excludes `repeated` at admission and requires a separate value and body proof. After admission the checker permits no extra use on the strength of `reenters` or `repeated` and publishes neither. A target can keep the facts that it states itself by the id of the operation, like a link.

**To be stated.** There is no value that is safe for all. Without a statement the declaration is left out.

| Fact | Must be stated for | Values |
| --- | --- | --- |
| `category` | every class | `value`, `owner`, `handle` |
| `escapes` | each input lent instead of copied and each origin of the result, including the receiver. For retention of an owned input containing loans see `keeps` | `no`, or `result` with the origin in the text. Any other way out leaves the declaration out. |
| `release` | every `owner` | `platform`: the platform releases it where its life ends; `finish`: the platform cannot do that, so the program has to give it to an operation that takes it as `owned` |
| `requires` | every reader operation and every authored operation callable without an unchecked premise | `nothing`, a condition that the compiler knows, or a text |
| `thread` | every operation; the profile of the output can state it once for all | `any`; the thread of a named input; the thread on which the program runs |
| `values` | every input for which the library takes only certain values | the list: texts, numbers, `true` or `false`. The argument has a value that typing knows and that is in the list, as in fixed inputs below. |

**Impossible combinations are IN10:** a function that is called later but not kept; a loan that is kept; `accepts passes` together with `fails no`. A function that changes what it has captured is refused where calls can overlap, also if it owns what it changes: section 9, "Calls that overlap".

**What the platform guarantees in general is a statement.** Safe Rust guarantees that a loan goes only where its lifetime allows. Section 6 lists these guarantees. They are the only general statements that a target makes.

### Authored contracts

The platform reader states evidence for the declarations it describes.
The author states facts on the declaration with [`attr`](target-access/27-attributes.md).
Bind the directive, marker and subject by declaration identity, including
aliases. Resolve the facts before checking signatures that depend on them.
Use the same typed contract and the same checks for both inputs. A fact
has exactly one supplier. A source marker cannot amend a reader contract.

```ts
import { attr, native } from "lang:attributes";
import { Unsafe } from "lang:unsafe";
import { Send } from "lang:capabilities";

attr(native({ category: "owner", release: "platform" }), {
    constructor: native({ thread: "any", requires: "nothing" }),
    "read(uint32)": native({ thread: "any", requires: "nothing",
        receiver: { escapes: "no" } }),
    "read(uint8[])": [native({ thread: "any", requires: "nothing",
        receiver: { escapes: "no" } }), { bytes: native({ escapes: "no" }) }]
});
export declare class Port implements Unsafe<Send> {
    constructor();
    read(index: uint32): uint8;
    read(bytes: uint8[]): uint32;
}

attr(native({ thread: "any", requires: "nothing" }),
    { bytes: native({ escapes: "no" }) });
export declare function count(bytes: uint8[]): uint32;
```

An overload at module scope has its own directive immediately above it.
A plain member name, including `constructor`, must select a single direct
declaration. For an overloaded member, use the name with its written input
types in parentheses, separated by commas. Compare tokens ignoring trivia,
omitting the receiver, retaining modes, qualification and type arguments.
Reject a stale, inherited, ambiguous or repeated selection. A parameter key
names a written input of that declaration. Match it to the formal position
once. A member array puts its input map last.

Read a nonempty record of literal facts, except the [import reference](#binding-a-native-declaration) in `binds`. Check each field and
nested key once, retaining its span. Keep exact number digits, decoded text
and ordered lists. Refuse spreads, computations, duplicate or unknown fields
and conflicting suppliers. Use ATTR01 through ATTR03 for placement, selection
and marker argument shape. An ill-formed platform answer is IN10.

Only evidence about representation and behavior beyond the signature belongs
in the marker. Derive copy and thread capabilities from `implements` using
[part 9](09-concurrency.md), including conditional trusted claims. Identity
is independent of copy. A copyable type could be a value or a handle.
Require `category` and owner `release` unless uniquely determined by a checked
role. Use the declared input modes and result origins. Infer `escapes: "result"`
for a loan explicitly named as a result origin. Other loans require a bound on
escape. No absent origin proves nonretention. Supply `takes` when the generic
parameter domain does not prove the provider accepts every allowed argument.

**Reader evidence for safety conditions.** For each operation, receiver
and input keep four exclusive states until source and reader have been
compared. A missing fact is Unknown. A proved absence is None. A known
obligation without prose, such as a raw unsafe declaration, is Required.
An explicit condition is Stated with its checked predicate or nonempty
text. Never encode Required with an empty string.

| Reader | Authored binding at the same position |
| --- | --- |
| Unknown | No inference of safety. An authored `nothing` cannot discharge missing evidence. Keep the ordinary conservative unsafe premise or refuse a missing mandatory fact. |
| None | May retain `nothing` or impose a stronger condition. |
| Required | Require nonblank authored condition text. Refuse an omitted condition, whitespace or `nothing` with EXTERNAL02 before reachability. A direct native call without a binding retains an unchecked premise. |
| Stated | Preserve the explicit checked condition, including its exact reader text. A weaker or different replacement fails EXTERNAL02. |

When neither side gives a separate condition for an input or receiver,
the whole-call promise covers it. No extra `nothing` entry is needed for
each scalar. A stated input condition still requires evidence at that
position. A whole-call acknowledgement cannot replace it.

Read `stateRequires(..., "required", null)` as Required from a reader.
A source binding must give the actual condition in words. No input or
operation with explicit blank text is valid. Publish the resulting
condition once, after this comparison and before any call. A raw
acknowledgement at a caller cannot repair an invalid binding.

An omitted `requires` on an authored external operation adds an unchecked
safety premise at the use. Only an explicit `"nothing"` or a discharged
condition permits a safe call. Keep possible failure, reentry and retention
where unspecified. Never infer unrestricted thread access or an invocation
schedule. Require the time of invocation and treatment of failure for a
callable input unless proved independently. Unknown loan duration, ownership,
thread, release or callback time is EXTERNAL01. A contradiction is EXTERNAL02.
An `unsafe` acknowledgement cannot supply missing evidence.

For a function, method (including a static method) or constructor with a
Tsonic body, the only permitted rule is `{ "requires": { "text": "…" } }`.
Use the same `stateRequires` on the whole operation. Check the body and
all its effects as usual. Require `unsafe` at the direct call or construction
(UNSAFE01). This acknowledgement does not cover arguments or calls inside
the body. Refuse a function value or interface implementation that would
lose the condition and a hook with no explicit call to acknowledge.
An interface method may carry the same rule. Calls through the interface
or a type parameter bounded by it need the acknowledgement. An implementing
method with its own condition requires a condition on the interface method.
An implementation without one can be called directly without `unsafe`.
A name without a declaration still gives IN10.

**Marker fields.** Each row also names the corresponding reader operation.
All packages use the same fields on all targets. Only a checked role may
introduce a platform-specific requirement.

| Field | Values | Function of the frontend |
| --- | --- | --- |
| `binds` | imported native declaration | bind the [reader identity](#binding-a-native-declaration) |
| `region`, `guard` | [bounded input](#bounded-native-inputs) | `stateFact` on the input |
| `fails`, `failslater`, `failsclose`, `ends`, `reenters` | `true`, `false` | `stateFact` |
| `category` of a class | `"value"`, `"owner"`, `"handle"` | `stateFact` |
| `release` of a class | `"platform"`, `"finish"` | `stateFact` |
| `identity` of a class | `true`, `false` | `stateFact` |
| `types` | a list with one object for each type parameter: `takes` with `"plain"` or `"any"` | `stateFact` with the subject `"type"` |
| `thread` | `"any"`, `"program"`, or `{ "input": 0 }` | `stateThread` |
| `requires`, also of an input | `"nothing"`, `"minimum"`, or `{ "text": "…" }` | `stateRequires` |
| `receiver` of an instance method | `writes`, `escapes`, `requires` on the object itself | use subject `receiver`, position zero |
| named input in the final map | `native` on one written parameter | the corresponding input subject and position |
| `keeps` of an input | `true`, `false` | `stateFact` |
| `escapes` of an input | `"no"`, `"result"` | `stateFact` |
| `runtime` | one key of the [closed list](program/writers.md#selected-boundaries), only where a writer implements the operation itself | `stateFact` |
| `foreign` | `{ archive: "key", symbol: "name" }` on an operation | link to the archive table of the declaring package |
| `callsThroughResult` | `"none"` under section 9 | `stateFact` |
| `device` of a class or function, `encoded` of a class, `devicePlace` of a function | boolean, see [kernels](25-kernels.md) | `stateFact` |
| `deviceBody` on a device method | name of the implementation function in the method's module scope, checked by [part 25](25-kernels.md#device-method-bodies) | `stateFact` |
| `deviceRole` of a function or `uniform` on a readonly device field, `deviceFeature` of a function or class | operation and feature in [part 25](25-kernels.md) | `stateFact` |
| `accepts` of an input | `"no"`, `"native"`, `"passes"`, `"kernel"` | `stateFact` |
| `writes` of an input | two of `"none"`, `"contents"`, `"replace"`: after success, after an error | `stateWrites` |
| `calls` of an input | a list with some of `"during"`, `"later"`, `"repeated"`, `"foreign"`, `"overlapping"`. Only an empty list means never. A nonempty list without `during` or `later` contradicts itself on an input or a result place (EXTERNAL02, IN10 in a description). | `stateCalls`, once for each word, or once with `"never"` |
| `values` of an input | a list of texts, numbers or truth values | `stateText`, `stateNumber`, `stateTruth` |

The frontend checks all declarations, including unused ones. No writer reads the marker or supplies missing evidence.

### Bounded native inputs

These facts belong to a parameter of a trusted synchronous external
operation. Admit by signature and contract, independent of module and
spelling. An unchecked operation cannot manufacture evidence. Check the
open declaration and the substituted signature before using the fact.
Require one of the following forms, without a conflicting fact about
escape, retention, writes, callback time or failure. Reject an incorrect
signature with EXTERNAL02. Existing ordinary contracts retain their rules.

```ts
import { attr, native } from "lang:attributes";
import { owned, mut } from "lang:ownership";

attr(native({ category: "owner", release: "platform" }), {
    spawn: [native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
        { job: native({ region: "receiver" }) }]
});
export declare class Group {
    spawn(job: owned<() => void>): void;
}

attr(native({ thread: "any", requires: "nothing" }),
    { body: native({ region: "fresh" }) });
export declare function scope(body: (s: Group) => void): void;
```

* `region: "fresh"` marks one synchronous read callback returning `void`.
  Its sole input is a read loan of a concrete, noncopyable native owner
  type. The operation returns `void`. Invoke once on this thread with a
  fresh token and without retaining the callback. An entry failure before
  invocation grants nothing. Join every registered use before leaving
  the call on either edge. Propagate failure under [part 9](09-concurrency.md#scoped-threads).
* `region: "receiver"` marks one owned synchronous callable with no inputs
  and result `void` on a read method returning `void`. Require a nonretained
  receiver of that token type. At use require the actual fresh parameter
  in its declaring body. The declaration supplies no other way to create
  a valid receiver. Preserve the region and token across resolution of
  aliases. Never infer either from a structural match. Check every possible
  callback body with its region, including separately compiled code. A
  call with no such evidence cannot launch work.
* Transfer the environment on acceptance. Invoke once on a worker and
  finish it before the enclosing call exits. Calls may overlap other
  jobs but cannot repeat the same environment. No unbounded retention,
  detached job or task result. Ordinary `owned<() => void>` transfers
  the environment without forcing the captures to move. Check each
  [loan through join](03-ownership.md#bounded-loans) and each thread obligation.
  This is a bounded handoff, never the ordinary combination of a retained
  loan and a later call. The provider implements launch and join. The
  checker proves that their declared boundary suffices.

An exclusive loan of a library guard is an ordinary mutable input.
There is no native guard parameter fact.

## 5. Three categories of a class

| Category | Meaning | Rules |
| --- | --- | --- |
| `value` | plain data. A copy is independent. | visible fields as in any class, or none, if the platform guarantees that copies are independent |
| `owner` | one owner, the platform releases it | only movable. Native code destroys it, exactly once, and the plan of releases says when. If it has a loan, the rules for loans in a class hold, and the origin is in the result type: `origins<Iter<T>, this>`. |
| `handle` | a name for an object of the platform that can have many names, or a value whose copies are not known to be independent, such as `CancellationToken` | see below |

**What a class contains stands in private fields.** The description of an owner has a field for everything of the program that a value of it can hold. The reader or the author of a native file writes it from what the platform says, and not from the real fields:

    export declare class Deque<T> {
        private items: T[];
        constructor();
        push(this: mut<Deque<T>>, item: owned<T>): void;
        iter(): origins<Iter<T>, this>;
    }
    export declare class Iter<T> {
        private items: borrow<T>;
        next(this: mut<Iter<T>>): T | null;
    }

- So every rule about storage, loans, threads, completion and release asks the same as for a class of the program, and there is no second way to say it. An empty `Deque<T>` contains `T` as a full one does.
- `T[]` says that the values lie behind a pointer, so a `Node` can have a field `Deque<Node>`. `T` says that they lie in the value itself. That is the careful form.
- Account for every non-static type parameter by position, including
  through indirect fields. For a described representation with hidden
  storage the reader states `storage` beside `takes` at the corresponding
  position of `types`. Use `stored` (an owned content edge),
  `pending` (a result held through delivery or disposal), or `absent`
  for that position. Visible fields already supply the corresponding
  edges. Reject missing, duplicate, contradictory or out-of-range
  evidence with EXTERNAL02 at the declaration. Never infer absence from
  an empty list of visible fields.
- A reader may prove `absent` only when no field, hidden payload,
  retained callback, in-flight operation or final release holds or uses
  an instance of that argument. Type identity, bounds, signature use
  and declared thread conditions remain. A condition variable retaining
  only a lock id may meet this rule. A job handle retaining its result
  until join or detach needs `pending`, even while no result is ready.
  Include pending values in release, lifetime, suspension, exposure and
  transfer proofs through settlement. A void completion carries no value.
  A Block of T always stores T for these purposes. Ordinary authored
  classes use their actual fields. No runtime role supplies an exception.
- No program can use a private field. Its name is free, as long as no member has it. If the class has constructors, the origin of a loan follows from their inputs, as in every class. Without one it needs no name.
- In `Program` the fields of an owner say what it contains. They are no layout: the category says that the form belongs to the target.

**Release and copy of an owner.** The release cannot fail, and it may read every loan inside. A library that can fail there has an ordinary method for it. `implements Clone` says that `x.clone()` calls the library and gives an independent value. The platform copies a list in a private field, so there `Clone` is asked of its items. A clone that can see the same object is no copy: it is a method, or it is left out. Neither the release nor the copy can be acknowledged, so a condition leaves the class or its `Clone` out.

**Boundary of a library.** Use platform values inside the implementation and convert them before exposing a [shared form](13-modules.md#4-the-file-of-a-module). For example, compare a native socket error with the platform's WouldBlock value and return the library's WouldBlock or Other case. A native failure keeps its kind, native code, text and place in the common failure report. An alias for a platform type is still that type.

**Native value equality.** The reader may state `equality: true` for a described `value` when its platform supplies total value equality on that exact type. It must read two values of the type and return a Boolean without mutation, retention, failure, reentry, thread restriction or precondition. A platform enum whose native comparison compares the underlying values qualifies, including aliases and unnamed values. No fact follows from the absence of fields or the existence of a method or operator with a particular name. Reject the positive fact for an owner or handle with EXTERNAL02. Check this in a module reached by an import, even when the program uses the type only as an input and never compares two values.

For `===` and `!==` require the same closed nominal type on both sides. Without the fact, keep BODY03 for external values. Publish [ExternalValue](program/checked-program.md#7-declarations-values-and-entry-points) in the comparison. The writer uses the proved primitive once on the two values in source order and negates the answer for `!==`. Do not box, compare fields or use object identity. A target without that primitive refuses the use. Evaluation during compilation has no native comparison. This fact gives no ordering, map key permission, switch constant or operator declaration.

**Handles.** `let b = a` gives two names for one object, and the library can have more. So:
- a handle has no visible fields, and nothing gives out a loan of the inside of its object. A method that returns a reference to the inside is left out.
- a changing method takes the handle by read if the handle has `identity`. Read protects the name and not the object. So no stage may take a call on a handle as free of effects, keep its result as a fact, or join two calls.
- a handle without `identity` can hold its data in itself, as a `struct` of .NET does. A method that the platform does not mark as reading only then takes the receiver by `mut`, so that it changes this one and not a copy: `hash.Add(1)`.
- in every other case `mut<Handle>` can only put another object into the place.
- it is sendable or shareable only if this is safe while other names exist, for every method that takes it by read, also the changing ones
- it cannot be marked with `@drop` or `@finish`. If an object has to be closed, `Dispose` or `close` is an ordinary method. Whoever wants the duty checked puts the handle into a class of the program with `@finish`.
- it is copied without a duty. `===` is allowed only with the fact `identity`. `Unknown` and a value whose copies are not known to be independent cannot be compared.

**Values that cross.** On a platform that shares and copies freely, only these can be passed and returned: numbers, truth values, texts, handles, functions, and values made of these. A value of a class is copied field by field on the way in and on the way out, so a change afterwards on one side is not seen on the other. This copy is an operation in the core program and not hidden in the backend.

The same holds for `T` of a library type with `takes: plain`: its argument has to be one of these, after all type arguments are put in, also inside fields, captures and interface values. It has no loan and no duty. So a `List<T>` of .NET takes numbers, texts, handles and plain values, but no owner. This is the careful value for a description. In a file of a program the author sees the `T` and answers for it, so there only a `takes` that is written restricts something.

**On a platform with owners**, as Rust and Mojo, the reader states `takes: any`. The library then owns what it gets, as a function of the program does, and its bounds stand in the text: a library that copies a `T` has `T extends Clone`. Only a value that somebody has to finish is refused, because the library would drop it. An item that goes into the receiver, as in `push`, is kept: `keeps` is `yes`. So a call is refused for an item with a loan exactly where it is refused for a method with a body that stores its input. What the platform asks of a type beyond that, such as a release that cannot fail, the target compares with its link. For a retained list the target must perform each item’s [checked end](program/checked-program.md#5-control-releases-and-failure) once, last live item first, hook before parts, continuing after failure and delivering the last error, or refuse that closed use before output with its own link diagnostic.

### Fixed native values

A reader can expose a named value such as `FileMode.Create` or a variant without data such as `Ordering.SeqCst`. Require a public, fixed value of the exact declaring type. No getter, computation, payload or stored variable qualifies. Keep the native identity even for two names with the same underlying value. Flags retain `with` and `has`.

The reader gives its ordinary zero-input static operation the whole fact `fixed: yes`. Only a reader can give it. In `signatures/inputs/external` require a single non-generic static member without a receiver, a closed owner, an owned result of that exact type and no inputs. Require a total read on any thread without a precondition, reentry or other effects. Refuse an incompatible description with EXTERNAL02, even for an unused member of an imported class. Preserve the fact in the checked signature.

Use the same static member lookup and access checks as a call, including aliases and namespace imports. Select that operation at the member expression, with no operands, and emit its native value once at that point. `FileMode.Create()` cannot call this value. An ordinary method still requires parentheses. There is no new kind of constant in the checked program.

A local binding, argument, return or comparison with native equality as defined above can use the result. No underlying number or symbolic constant reaches the evaluator. Do not accept a module constant, `comptime`, static argument or `switch` label requiring that value. Use `if (mode === FileMode.Create)` when equality is available.

## 6. What each platform says

Checked with a small library in each language and the platform's own tool: `System.Reflection`, `rustdoc` with JSON, `mojo doc` with JSON.

| Question | .NET | Rust | Mojo | JavaScript (`.d.ts`) |
| --- | --- | --- | --- | --- |
| types, generics, bounds | yes | yes | yes, partly as text | yes, also types that Tsonic does not have |
| exact numbers | yes | yes | yes | no, `number` is `float64` |
| absence | as an attribute | `Option` | `Optional` | if written strictly |
| access of an input | `ref`, `out`, `in` | yes | yes | no |
| where a loan goes | `ref` and `Span` only | lifetimes | origins | no loans exist |
| category | struct or class | from the type | from the type | handle, or plain data |
| can fail | no | `Result` | `raises` | no |
| threads | no | `Send`, `Sync` | no | one thread |
| conditions | `unsafe` | `unsafe` | unsafe types | none that damage memory |
| works in the output | attributes for NativeAOT | features | - | `exports` |

**General guarantees that a target may state:**

| Platform | Guarantee |
| --- | --- |
| .NET | Objects are handles. The [call thread rule](#native-source-imports) applies independently of the assembly’s memory safety rules. In a module that follows version 2 of the memory safety rules (.NET 11), `requires` is `nothing` for a function without `RequiresUnsafe`, and the rules of C# for references say where a loan goes. In every other module nothing is known from the attributes. The target states `nothing` when the module belongs to the framework of the pinned version, for which the target itself states `nothing`, except for functions with a `ref`, a `Span`, a pointer or an address as a number and for the types whose purpose is unchecked memory, which it lists. Every other module is described too, but each operation has a text in `requires`, such as "`Markdown.ToHtml` of Markdig 0.38: it is not known that it and the objects that it returns and keeps use memory correctly", so a call of it is acknowledged with `unsafe`. No reader can prove more: unchecked IL has no mark, and of 83 packages 3 could be verified completely. `out` is set if the call ends normally. `accepts` is `native`: a library can catch an exception. |
| Rust | Safe functions need nothing. A loan escapes only if its lifetime also stands in the result, in another input, in the receiver or is `'static`. In the first case the origin is in the text. In the others the function is left out. |
| Mojo | A loan goes only where its origin stands, as for Rust. Nothing says that a function is safe to call: a name with `unsafe` shows a condition, and a name without it shows nothing. So `requires` is `nothing` only with written rules, or for the functions of Mojo's own library of the pinned version that the target lists, each with the sentence of the documentation and a test at its limits. A type that cannot be moved is left out. |
| Every target | `nothing` for an operation needs evidence: a guarantee of the platform, the library of the platform in the pinned version, or written rules. An operation without evidence is not left out for this reason alone. It has a text in `requires`, and the program acknowledges each call. The text names the operation, the library and its version, every condition that is known, and what the author of the program vouches for, including what the library keeps. It also covers later calls that the author writes on the objects that the operation returned, virtual ones included. A step that has no place in the source where it could be acknowledged is left out if it has a condition: an automatic release, a conversion, a default, a step of a protocol or of a loop, a function that supplies an interface. A native file with rules can offer it. A text never takes the place of a missing fact: where a loan goes, whether two inputs can be the same, how long something lives, calls of a function, release and thread. Without these the operation is left out. The reader needs a separate basis for `thread=any`. For .NET and Rust the [call thread rule](#native-source-imports) supplies it. A memory safety acknowledgement alone never does. No setting trusts a library as a whole. |
| JavaScript | Objects are handles, `requires` is `nothing`, `accepts` is `native`. The profile states one thread for the program, which can be a worker. A function is called on it, but can overlap with itself. |

**Differences that a target has to keep:**

| Case | Rule |
| --- | --- |
| Rust `panic` | It is not an error that a program can handle. Every form of the output is built so that a panic ends the program at once, without `finally` and cleanup. `fails` comes from `Result`, and from a conversion that can fail. |
| an error of a passed function that is called later | It has no caller that could receive it. The function must not fail, unless the library has a stated way to deliver the error. |
| `usize`, `nint`, `Int` | the width of the selected platform |
| `null` and `undefined` as different inputs | Leaving out an input is an overload. If a library treats `null` and `undefined` differently for the same input, only the call without it and the call with a value are described. |
| a result that may be `null`, or has no annotation | `T \| null` |
| `Fn`, `FnMut`, `FnOnce` | how often and overlapping |
| Mojo `ref` with open mutability, `out`, `deinit` | two overloads, the result, `owned`. If this does not fit exactly, it is left out. |
| a bound that Tsonic does not have, such as `new()` | left out |

**Reading.** Parsing an existing metadata document does not execute the described application. Producing or refreshing that document can execute third-party code. The Mojo reader uses `mojo doc` on installed sources or a compiled `.mojoc`. C# reads restored compile assets and current imported assemblies. The SDK checks local sources with the generated code in one project. Report missing or stale inputs with the user command under [B8](13-modules.md#8-building). The reader must not initialize, restore or build the user application. Rust uses locked offline `cargo metadata` for crate identities. Rustdoc type checks a crate when its signature data is absent or stale. The pinned stable toolchain needs `RUSTC_BOOTSTRAP=1` only for this read of unstable JSON, never for a program build. Check the format version. Build scripts and procedural macros of the crate and its dependencies can run even during `check`. Use trusted inputs. Offline resolution and a separate cache do not restrict what third-party code can do.

## 7. One form for each kind of thing

| In the library | In the description |
| --- | --- |
| function, static method, extension method | function, static method, function with the receiver as first input |
| `&T`, `&mut T`, `T`; `imm`, `mut`, `var` | read input, `mut<T>`, `owned<T>` |
| reference as a result | `borrow<T, a \| b>`, `mut<T, a \| b>`. A number or a text that can only be read is copied instead. `mut<uint8>` stays a loan. |
| reference that may be missing | left out, unless it can be copied |
| constructor | constructor. If none can be described, `new` is refused with the reason. |
| property, indexer | a method that reads and an overload that writes; `get(index)`, `set(index, value)` |
| event | a method that takes the function and returns a handle with `remove()` |
| optional input, default value | overloads |
| variable number of inputs | overloads up to a fixed number, and one with a list if the library has it |
| `ref`, `in` | `mut<T>`, `T` |
| `out` | part of the result. If the function gives nothing else and has one `out`, this is the result. Otherwise the result is a [record](20-records-and-patterns.md) with a field for each `out` under its name, and `returned` for what the function gives itself, if it gives something. An `out` that no field can hold, or whose name is `returned` beside such a result, leaves the function out. |
| missing value | `T \| null` |
| `Result<T, E>`, `raises`, exception | the result `T`; the operation fails with an `Error` that has the text |
| enum | a class with [fixed native values](#fixed-native-values). Flags also have `with(other)` and `has(other)` and keep the exact width. |
| enum with data | a union of one class for each case |
| tuple | a [record](20-records-and-patterns.md) with `first`, `second` and so on, or the names that the library gives. **Reason** for a record here and for `out`: the library has no name for this type, and `const { returned, result } = …` takes it apart, which a class of a library does not allow. |
| delegate, closure, function pointer | a function type |
| function type with several signatures | overloads |
| `A & B` of object types | one class with the members of both |
| interface, trait | interface, with all its requirements. A requirement with a default is left out, and a class that has it has it as a member. If another requirement cannot be described, the type is a handle with the members that can, because a class of the program could not implement it. An associated type is a further type parameter that the implementing type fixes. |
| base class | inherited members, and `asBase()` for the same handle as its base class |
| static parameter | `N extends comptime<int64>` |
| operator | the same operator, or a method with a name |
| iteration | ordinary checked wrapper implementing the [cursor protocol](26-public-contracts.md#5-borrowed-iteration) |
| asynchronous result | `Task<T>` |
| input with a fixed list of values, such as `"utf8" \| "hex"` | a `string`, a number or a `boolean` with the fact `values`. Such a function cannot be passed on as a value or fulfil an interface, because the list would be lost. |
| type that has only fields, such as the options of a call | a class of the category `value` with these fields. The constructor takes the required ones. A field that can be left out is `T \| null`, and `null` means that it is not passed. If a field decides about the result, such as `withFileTypes: true`, each value of it is a class of its own, and the field is fixed there and cannot be written. |
| value that a module exports and that can change, such as `process.exitCode` | a method that reads and one that writes the real place in the library |
| constant without a known value, such as `os.EOL`, and a static property of a class | a method that reads it |
| export without a name, such as the default export of a module of JavaScript | an export with the name of its declaration, or if it has none, with a name that the target makes from that of the module |
| `any`, `unknown`, `object` | `Unknown` |
| text | `string`. The link says how it is converted. A loan never points into a converted text. |

**An asynchronous result.** Publish the [three effects](program/checked-program.md#7-declarations-values-and-entry-points) for the selected operation. Entry failure gives no result. A task or producer successfully returned can fail at await or request. Ending that particular work can fail independently. Neither later possibility is excluded by successful entry or by lack of an entry error. Apply the same [thread and transfer obligations](09-concurrency.md#8-external-operations) to every supplier.

**What holds for native files on every target.** A native file is code of the platform. Its functions have the types of the platform that the target gives for the types in the declaration, and it uses nothing of the output.

| | |
| --- | --- |
| a task and an async sequence | They have the form of the platform: a `Promise` and an async iterable on JavaScript, `Task<T>` on .NET, the pending form of the runtime on Mojo, a future and a struct with `async fn next` on Rust. The backend converts them at the call. The type gives the conversion. Section 4 gives the three failure facts. .NET leaves an async sequence out: closing an `IAsyncEnumerable<T>` can wait, and closing here ends at once. |
| a task as an input | only `owned`, because it is waited for once. Another one is refused by the target. |
| what happens when the file is loaded | nothing that can be noticed. It may prepare private data. |
| what stays between two calls | Maintain the declared lifetime and identity across calls. Give each thread its own thread-bound state and the matching loop. Keep hidden state out of the source declaration. Each writer supplies the storage and calling convention, for example a loop object holding retained callbacks. |

**A function that a library keeps.** The library owns it and ends it exactly once on the program thread, after its last call or when detached, whichever ends its use. This includes cancellation, removal of a listener, release of its source and a call that failed. If a call is still running, wait until it returns or fails. An error of the end follows the rule for an error of the call. Mojo and Rust end remaining handlers with the loop. In C# account for each invocation of a retained delegate and detach it deterministically. JavaScript makes no guarantee for a listener still attached at program exit.

**Several signatures of one function.** For each number of inputs and each kind of input that has a form, the reader determines which signature the platform compiler selects. Query the compiler or its in-process equivalent, or prove the unique fully typed binding from metadata and compare that resolver with the compiler in conformance cases. Omit uncertain selections. Never select the first matching candidate. If it always takes the same one, that is the description, and signatures that say the same are one. An input that accepts several types is described with those types that have a form. If the answer is not the same for all values, the call is left out. An input is never made wider to get a result.

**Left out, with this reason:** needs a subclass; members of `dynamic`, and reflection; not possible with NativeAOT; a loan goes to a place that the description cannot name; absence inside absence would be lost; two overloads have the same form in Tsonic; a bound has no form in Tsonic; a macro; a type that cannot be moved.

**Names.** The spelling of the library stays. If Tsonic cannot have it, one rule makes the name on every platform: a nested type is `Outer_Inner`; if one name stands for several types with a different number of type parameters, those with parameters get the number, as in `Comparer_1`. If that name exists too, the type is left out. A message about an operation of a library, or about its description, shows the native name. A message about something left out shows the name in Tsonic, and its reason can have the native one.

## [8. Examples](details/14-examples.md#8-examples)

## 9. Use of the answer

1. `project/descriptions` checks the form of an answer and its limits, puts the text together and keeps the place of each id. It does not interpret a fact.
2. The text goes through the same parser, names and signatures as a file. A finding in it is IN10 with the id, the native name and the code of the finding.
3. `signatures/inputs/external` matches facts with declarations, adds the careful values, refuses a contradiction or a missing statement, and makes one contract for each operation.
4. The use of something left out is LINK10 at the use, with the reason. An overload that is left out keeps the number of its inputs and what is known of their types. If it could fit a call, the call is refused. So no other overload is chosen silently in its place.
5. `Program` gives each use its id, declaring class if any, contract, closed receiver, type and static arguments. The id selects the link. It has no grammar from which a target may recover the class or the kind of call. The backend calls exactly the linked function. If the platform compiler selects overloads again, as for Mojo and Rust, the output has to be written so that only the linked one fits. Otherwise the target refuses.

**Inside**

1. *Collecting the answer.* `project/input-data` keeps the rows as they come. The first `describeModule` ends collecting: a later `wantedModules` or a new source is IN10. The answer is admitted once, by `checkSource`.
2. *Items.* `source/items` has one row for each id: its name, native name, module and statements. A second use of an id to declare or omit is IN10. The rows keep their positions. A declaration leads to its row through `Items.placed`.
3. *Text.* `project/descriptions` makes one source for each described module:

        export declare function statSync(path: string): Stats;
        import type { Stats } from "…";                  // a referTo
        export { Stats as FileStats } from "…";          // a passOn

    The k-th path in it is the module of the k-th id, so the text behind `from` is never looked up, and no source of a program can write it. The compiler keeps where the text of each item begins. This source is parsed, bound and counted for the limits like a file.
    A description has no package settings of its own. Its signatures can name every language declaration. This private scope does not introduce names into an importing file.
4. *Place.* After parsing, each item gets its declaration: in a described module by its beginning, in a file by its bound directive. A declaration in a file has no other source of evidence. In a description, match the form in [part 11](11-interface.md) too. A class or interface needs `declareType`, each member its own `declareMember`. An alias, constant or interface head takes no facts. An interface requirement allows only the whole text condition of section 4. A mismatch or missing pairing is IN10.
5. *Contract.* When the signature of an operation is formed, `signatures/inputs/external` makes its contract from the statements, once. The contract is a row beside the header. Later stages use it for operation effects. Class contents, type crossing and marker arguments have their own readers. When a signature with type parameters is applied, `signatures/headers/applied` closes the contract with it.
6. *Findings.* A finding inside a described module is no fault of the program. The whole answer is then IN10, with the id, the native name and the code of the finding. A missing or wrong statement about a function in a file is EXTERNAL01 or EXTERNAL02 at its declaration, because the author of the file can correct it.

**The contract of one operation**

| Part | From | Without a statement |
| --- | --- | --- |
| can fail at entry, execution, close | `fails`, `failslater`, `failsclose` | yes at entry and for each applicable later effect |
| can end | `ends`; has to agree with the result `never` | as the result says |
| condition | `requires` on the whole, receiver or input. Only a signed integer input permits `minimum`. | Authored: an unchecked safety premise at each use ([section 4](#4-facts)). From a reader: each use is LINK10. No extra condition on an input or receiver. |
| thread | `thread` | Authored: EXTERNAL01. From a reader: each use is LINK10. |
| what happens to an input after success and after an error | `writes`; only for a `mut` input | the [default in section 4](#4-facts), with `none` on the error exit if it cannot fail |
| whether an input is kept | `keeps`; only for an `owned` input | yes |
| where a loan goes | `escapes`: `"no"`, or `"result"` if the result has the input as its origin | EXTERNAL02 for an input that is a loan and no plain value |
| calls of a function | `calls`, `accepts` | an input that is lent is not called later. Everything else is possible, and the function must not fail. |
| fixed values of an input | `values` | every value |
| other calls of the program | `reenters` | yes. What a library has kept owns what it uses, so no loan or fact of the caller depends on it. |

**A mutable slice input.** At the declaration, use the input type after resolving aliases. For `inspect(s: mut<Slice<uint8>>)` the function may write the elements of the [lent range](17-arrays.md#2-rules). It cannot replace the range. Refuse `replace` in either position of `writes`, even if the function is never called. Keep explicit `none` or `contents` on each possible exit. As for other inputs, an operation that cannot fail permits only `none` after an error. For `mut<uint8[]>` the function can replace the list itself. Check these rules once when forming the contract, before any target binds the function.

**Records at a copying boundary.** The field-by-field copy in section 5 is required in both directions. The core program does not yet provide this operation for records. A record is therefore unsupported at a boundary that requires this copy, including as an argument of a library type with `takes: plain`. This limitation also applies when all its fields are numbers.

**Not supported yet.** The contract then has a reason instead of a permission, and each use of the operation is LINK10 with it and the native name, as a call and as a value. These include a foreign call outside the owned transfer below, missing `calls`, a function that must not fail (`accepts` is `no`), a function whose calls can overlap if it can change something (rules 2 to 4 below), and `thread` with an input. An operation that is not used is no fault.

**One owned foreign call.** Require an explicit `foreign` time with `during` or `later`, no `repeated` or `overlapping`, and `accepts: native`. These are the maximum calls allowed by the library contract. In addition the writer must implement the single transfer described in [part 9](09-concurrency.md#6-threads). It cannot rely on absence of reentry for any ownership decision.

The parameter itself must be an owned synchronous function. Its inputs cross by ownership with `Send` proof. Its result crosses as an owned `Send` value or no value. Reject loans, hidden callbacks, unproved methods, an unsupported failure policy and foreign calls through a returned value. Preserve the fact on the closed parameter rule for the checker and the writer. Taking the external as a value would erase the condition, so apply EXTERNAL03. A direct call requires the body and capture proof of part 9. No library or function name confers this permission.

**Calls that overlap.** Two calls of one function overlap if the second one begins before the first one has ended: the function calls something that calls it again, or it is async and is suspended when the library calls it the next time. All of this is on one thread. A call on another thread requires the independent transfer proof above. Missing information does not establish that proof.

1. **A function that only reads what it has captured can be given.** Nothing more is asked at the call, for these reasons:
   - The access of the input says already which functions can arrive. Only an input `mut<F>` takes a function that changes a capture. For a read or an `owned` input it is ARROW02, and so it is for a function in a field, an element, a union or a result ([part 6, section 6](06-closures.md)). This holds for `move(arrow)` too.
   - What such a function can reach is never changed by its own calls. It lends its captures for reading, and any number of calls can do that at once. A captured value that it owns cannot be replaced, moved out or finished in it. A `Mutex`, an `Atomic` and a handle of a library can change, and they have rules that do not depend on who calls: a lock that this thread holds already is an error of `lock`.
   - Inputs, locals and temporaries belong to one call.
   - A loan of a capture needed across a suspension must pass [part 9, section 5](09-concurrency.md#5-what-lives-across-a-suspension). Report SUSPEND03 at the site given there if the proof fails.
   - What a library has kept owns everything that it uses. So a call that comes back into the program during another one breaks no loan and no fact of a caller, as with `reenters`.
2. **An input `mut<F>` cannot be called overlapping.** A function that changes a capture needs exclusive access for the whole call. Explicit overlap contradicts the type even when another fact would prevent use, including a foreign call or a missing error policy. Check this at admission on inputs and result places (EXTERNAL02, IN10 for a described library). A `mut<F>` in a field, or as an input or the result of a function that the library gets, is LINK10 at the use, and so is a `mut<T>` for which the application has a function. Without a statement about `calls` the careful value is `foreign` and `overlapping`, and it is LINK10 at the use.
3. **A `mut` input of the function itself is not supported yet.** For `(buffer: mut<Buffer>) => void` nobody says that the library gives a different `buffer` to two calls that overlap. Each of them would have exclusive access to the same object. The contract has the reason "a function with a `mut` input whose calls can overlap is not supported yet". The contract has no fact for a guarantee of exclusive access across calls such as Rust’s `&mut`.
4. **A function at any depth is a function that is given.** `calls` and `accepts` belong to every input through which the library can get a function, and they hold for all functions that it gets there. Without a statement the use is LINK10. A statement at an input that can hold none is EXTERNAL02. `signatures/descriptions/callbacks` gives the one answer. It follows what a value really contains, and in which direction it goes:

   | Reached | What follows |
   | --- | --- |
   | a function that the library gets | It is one. Its result goes to the library too, and its inputs come from the library. |
   | a function that comes from the library, as an input of the one above | It is none, because the program calls it. What the program gives it goes to the library, and its result comes from there. |
   | a value of a class of the program, or a category `value` | its fields, with the type arguments in their place. A type argument that no field uses is not asked, and a class without type arguments is asked as well. |
   | a handle | nothing. What is in it belongs to the library. |
   | an array, a list, a slice, a map, a set, a `Arc`, a task and so on | what is inside |
   | a union | each part. A part that is still open or was seen before does not end the search. |
   | an interface value | It counts as a function, because the library can call its methods. If calls can overlap, it is not supported yet: nobody sees here whether a method changes something. |
   | a type parameter | It is open. A statement is allowed. The question is asked again when the application gives the type. |

   What stands behind a `mut`, and what is in a `Mutex`, goes in both directions. The fields of a class are read once for each direction, whatever its type arguments are, so a type that contains itself ends the search. The work is counted.
5. **Core and `Program` say nothing new.** A target sees at the access of the input whether the function changes a capture. That is `Fn` or `FnMut` in Rust. JavaScript and .NET need no difference.

| Written, for a package with `map(list: string[], call: (x: string) => string): string[]` | Result |
| --- | --- |
| `map(list, (x) => x)` | accepted |
| `map(list, move((x) => \`${x}${end}\`))` with a local `end` | accepted, the function owns `end` |
| `map(list, (x) => \`${x}${end}\`)` | ORIGIN02 because the package may keep the function, and nothing in its types says that it does not |
| `map(list, (x) => { count += 1; return x; })`, with and without `move` | ARROW02 |
| `each(call: () => Task<void>)` with an async arrow that copies a capture before its first `await` | accepted |
| the same with a caller loan of the capture needed after the `await` | SUSPEND03 without the proof of part 9 |
| `run(call: mut<() => void>)` with `"during"` and `"repeated"` | accepted, also for a function that changes a capture |
| the same with `"overlapping"` | EXTERNAL02 at `call`, IN10 in a described library |
| `fill(call: owned<(buffer: mut<Buffer>) => void>)` with `"overlapping"` | LINK10 at the use, not supported yet |
| `all(calls: owned<(() => void)[]>)` without `calls` | LINK10 at the use |
| the same for an `owned<Box>`, if `Box` has a field `() => void` | LINK10 at the use |
| the same for a `Tag<() => void>`, if no field of `Tag<T>` has a `T` | accepted, there is no function in it |

The question needs the fields of all classes, and a class can stand behind the function that uses it. So `signatures/inputs/external` puts what is stated about the calls into the contract, and `signatures/descriptions/callbacks` asks when all headers are complete: for each declaration, both whether the statement is allowed and whether a missing one prevents the use. `signatures/headers/applied` asks again for each application, with the types put in. A direct call, a function value, a name that is passed on and the trial of an overload all read the one contract. The cases are the rows above, each also through a type parameter and as a function value, and a run on Node in which the package calls the function again from inside of it and while it is suspended.

**Functions that a function of the result gets.** A library can give a function that itself takes one:

    export declare function cors(): (req: Request, res: Response, next: owned<() => void>) => void;

The program gives `next` to the library when it calls the result, and at that call only the type is known. So the description of `cors` says it. A statement belongs to one place in the declaration, because two inputs can differ. `next` is `owned`, because the library can call it later. A plain `next: () => void` is lent for the time of the call.

- **Places.** The inputs of the functions that come from the library with the result are numbered from 0, in the order in which the declaration writes them: `req` is 0, `res` 1, `next` 2. This is the subject `"result"` with this number. Functions in a list, a union, a task or behind `null` count as well, and so do those that such a function gives as its own result, at any depth: in `(a: A) => (b: B, call: () => void) => void` they are 0, 1 and 2.
- **A record** is followed through its fields, in both directions, as a class is. In a result its fields are parts of the text, so the functions in them have places, in the order in which the fields are written and not in the order of the record.
- **An alias is opened at each use,** also one with type arguments. With `type H = (next: owned<() => void>) => void` the result `H | H` has the places 0 and 1, although the union has one part. The count comes before unions are made simple and before a type is put in for a type parameter, and is never made again from a closed type. Each use of an alias is counted as work, so the limit of the project ends a declaration that grows without end.
- **What is inside of an input has no number of its own.** For `next: (done: () => void) => void` one statement holds for `next` and for everything that the library gets through it. It is the rule for the inputs of the operation itself (rule 4 above).
- **What is stated.** `calls` and `accepts`, with the same values and the same rules: `later` needs an input that is `owned`, an input `mut<F>` cannot be called overlapping, and a statement at an input that can hold no function, or with a number that no place has, is EXTERNAL02. The access in the text says already whether the library keeps the input, and `during` is the time of the call of that function.
- **Storage factories.** The platform package declares [process](16-our-libraries.md#process-storage),
  [thread](16-our-libraries.md#thread-storage) and executor storage as
  ordinary external operations. The declaration carries the payload bounds
  and result type. State failure, reentry, thread, owned factory, synchronous
  calls, nonretention and the no-call guarantee on the result independently.
  For a directly callable owned input that the operation may call only
  during entry and does not keep, follow the supplied function and its
  release. Apply this rule to any such input. No storage runtime role or
  compiler restriction on the library's owner type is involved.
- **No calls through the result.** An operation may state `"callsThroughResult": "none"` in its `native` marker, or equivalently `stateFact(project, id, "whole", 0, "callsThroughResult", "none")`. This promises that the supplier neither invokes nor hands on for invocation any callback it can obtain through the result, now or later. Apply it also to parts without numbers and after substitution. It cannot coexist with a statement permitting a call through that result. It supplies no fact about the operation's own inputs, origins, retention, writes, sharing or thread safety. A program receiving the value can still invoke its own callbacks.
- For example, storing and returning a shared owner whose mutex contains a weak listener does not require the supplier to invoke a listener. The supplier can state the promise. A factory input invoked on entry still needs its own `calls` and `accepts`. Check the same declaration with unrelated names, with the fact omitted, with a conflicting result statement and with an input that lacks its own facts. The following rules for missing evidence apply in the absence of this promise.
- **Without a statement** the use of the operation is LINK10, if the library can get a function there. The use of `cors` is the place, before the value is assigned, returned or converted, because nobody can tell later where a function value came from.
- **Every place is asked by itself.** `make<T>(): ((a: T, call: owned<() => void>) => void) | ((b: int32, call: owned<() => void>) => void)` has the places 0 to 3. In `make<int32>()` both parts are one function. The statements of 1 and of 3 must both permit the use, and neither replaces the other.
- **Type parameters.** `signatures/headers/applied` asks again with the types put in, for each place of the declaration. A type that is put in moves no number and adds none. If the result is a `T` and the application gives a function for it that takes a function, no place exists, and it is LINK10.
- **Parts that the text does not open.** A class of the program in the result can have a field with such a function, also through a type argument. It has no number. Without the no-call promise it is LINK10 if the library really gets a function there. A field `(n: int32) => void` needs nothing. A handle has its own members, each with its own statements. If a member lends something of the object as `mut`, or gives a `Mutex`, the program can put a function into it, and that is LINK10 as well.
- **Limit: interface values.** A value of an interface counts as a function in both directions. So a callback that receives an interface value from the package is refused when its calls can overlap, and an operation whose result has one is LINK10. It can become narrower when the methods are followed in the other direction.

| Form | |
| --- | --- |
| `native` | `result` is an ordered list with one entry for each place: an object with `calls` and `accepts`, or `null` for a place without a statement. An empty object is refused, as everywhere in the language. `null` entries at the end can be left out. |
| interface ([part 11](11-interface.md)) | `stateFact(project, id, "result", 2, "accepts", "native")`, and `stateCalls(project, id, "result", 2, "during")`, once for each word |

    "cors": { "fails": true, "thread": "program", "requires": "nothing", "inputs": [],
              "result": [null, null, { "calls": ["during", "later", "repeated", "overlapping"], "accepts": "native" }] }

*What the reader of TypeScript declarations states by itself.* Nothing in a `.d.ts` file says how a function is called. But two things are true for every function on JavaScript: it is called on the thread of the program, and an error that it throws can be handled there. The rest gets the widest value: during the call, later, often and overlapping. So the reader writes `owned` and states both facts at every place that can hold a function, as it does for the inputs of the operation, and `cors()`, `express.json()` and `Router()` need no file with rules. The numbers are those of the declaration that it writes, not of the `.d.ts` file. A reader for .NET cannot do this: a delegate can be called on any thread, so it is LINK10 unless the evidence of section 6 says more.

A path of steps, such as `["result", "input", 2]`, was the alternative. It needs a step for each list, union and task on the way and a second way to write a position, and the number says the same.

| Written | Result |
| --- | --- |
| `cors()` with the statement above | accepted, also for a `next` that owns captures |
| a `next` that lends a local | ORIGIN02 at the call of the result, as for every owned input |
| `cors()` without it | LINK10 at `cors()` |
| `"later"` at a place `next: () => void` | EXTERNAL02 |
| `"calls"` at place 0, a `Request` that is a handle | EXTERNAL02 |
| `open(): (list: mut<Buffer>) => void` | accepted, the library gets no function |
| `on(): (call: owned<(list: mut<Buffer>) => void>) => void` with `"overlapping"` | LINK10 (rule 3) |
| `first<T>(): (value: T) => void` with nothing, as `first<int32>()` and as `first<() => void>()` | accepted, and LINK10 |

`signatures/relations/places` reads the result of each declaration once, when all headers are complete, and gives a list: the places with their numbers, and the parts that the text does not open. Their types keep the type parameters of the declaration. `signatures/types/publication` keeps the list beside the contract, `signatures/descriptions/callbacks` asks for each entry, and `signatures/headers/applied` does so with the types put in.

**Type parameters.** An external function can have type parameters: `export declare function make<T>(): T;`. Each application, such as `make<int32>()`, has its own closed signature, contract and row in `Program`. The rule is: an application is checked like the same declaration with the types written out. What would be EXTERNAL02 at such a declaration, for its author, is LINK10 at the call here, with the reason, because the author of the call has chosen the type.

- At the declaration only that is refused which no type argument can make right. A fact about functions (`calls`, `accepts`) may stand at an input of type `T`. It says what the operation does if `T` is a function. `calls` without any kind of call says that it never calls it, and then `accepts` is not needed.
- With the types known, `signatures/headers/applied` decides: whether the operation can end (`make<never>()` cannot), and whether this agrees with a stated `ends`, `true` or `false`; whether an unsupported class is among the types; whether a function is given for an input whose statements do not allow it, as `take<() => void>` without `calls` in `take<T>(x: owned<T>)`; and whether each loan of the result has an input that can give it. A loan for reading comes from an input that is lent, or from a loan inside of an `owned` input. A loan for change needs an input that is `mut`, or a loan for change inside. So `make<View>()` is refused, `extract<int32>(1)` with the result `borrow<int32, x>` too, and `wrap<Edit>(x)` with `x: int32` if `Edit` has a field `mut<int32, v>`. `signatures/inputs/supply` answers this for a declaration with closed types in the same way, where it is EXTERNAL02.
- For a described library the rule of section 5 for `T` holds as well. A file of the program and the operations that the compiler itself owns are not bound by it, as with types that are written out. Their author states what happens to a `T`, and `T` can then be any type of the program.
- Inside a generic function of the program the type can still be open. The contract is then closed when that function is applied. The finding stands at the external call, and the application that leads to it is attached, as for NUM04.
- A function with type parameters is no value (BODY05), so an application reaches a function value only through an arrow that calls it.

| Written | Result |
| --- | --- |
| `make<int32>(); make<string>()` | two rows with one id |
| `take<T>(x: owned<T>): void` with nothing about calls, given `() => { }` | LINK10: it could be called on another thread |
| the same with `calls: []` | accepted, because the function is never called |
| `make<never>()` with `ends: true`, `make<int32>()` with `ends: false` | LINK10: the statement does not agree with the result. Without the statement, and with the other one, each is accepted. |
| `wrap<T>(): T { return make<T>(); }`, used as `wrap<View>()` | LINK10 at `make<T>()`, requested by `wrap<View>()` |

**Results that can hold a loan.** A result that is a function or a type parameter can hold what an input lends, and the text says which input: by the rules of the language for the one input that is possible, or with `origins<…>` if there are several. `escapes` has to be `"result"` for exactly these inputs. It is a second statement of the same thing and never makes the text mean less, because everybody who reads the declaration relies on its text.

| Text | Statements | Meaning for the program |
| --- | --- | --- |
| `later(call: owned<() => void>): () => string` | `escapes: "result"` for `call` | the result lives as long as what `call` has captured by loan. If `call` is kept, it holds no loan, so nothing is restricted. |
| `pair(a: owned<() => void>, b: owned<() => void>): origins<() => string, a \| b>` | `"result"` for both | the same for both. Without `origins` the text is ORIGIN01. |
| `log(name: string): () => string` | `"result"` for `name` | the result does not outlive the variable that is given. A constant text is no limit. |
| `S.get<T>(): T` of a handle | `"result"` for the receiver | with `int32`, a text or a handle for `T` the result holds nothing. With a type that would hold a loan the application is LINK10, because a handle is copied and lends nothing. |
| `S.reader(): () => string` of a handle | `"result"` for the receiver | the result does not outlive the variable with the handle |

**A result without a source.** A function that comes back is bound to an input also if the library keeps nothing of it. `origins<() => string, never>` says that it is bound to none ([no source](../../../../../docs/language/OWNERSHIP.md#no-source)). Then every input and the receiver need `escapes: "no"`, and `"result"` is EXTERNAL02. Without `never`, `escapes: "no"` is EXTERNAL02 for such a result. So these three are refused with `log(name: string): () => string` and a handle with `reader(): () => string`, and right with `origins<() => string, never>`:

    function named(a: string): () => string { const b = a.trim(); return log(b); }      // ORIGIN02: a local text
    function reader(): () => string { const s = open(); return s.reader(); }             // ORIGIN02: a local handle
    const read = open().reader(); read();                                                // LOAN02: a handle that nothing keeps

Without `never` the third one is right if the handle has a variable.

**Classes.** A class of a library takes the way of every class, and what has no body takes the way of every external operation. No stage has a second way for it.

1. *Text.* `declareType` gives the head, `declareMember` the members. `project/descriptions` writes `head { members }`. A member has its own `Item`, and its place is the beginning of its text, as for a function.
2. *Syntax.* `declare class` is a `Contract` with the role `contractExternalClass`. Its methods, static methods and constructors have no body and end with `;`. `body` of a `Constructor` can be null. A member with a body, a decorator, or `private` on anything but a constructor or a field is a finding of the grammar. In a file of a program it needs statements, as a function without a body does; otherwise it is EXTERNAL01.
3. *What is external.* A routine without a body that is no requirement of an interface, and a constructor without a body. One question answers it, `externalOperation` in `syntax/nodes/declaration`. The declaration needs no separate flag for this.
4. *Header.* `ClassHeader` has the `Category` of the class or null for a class of the program. The category is stated, and the head has to agree: `implements Copy` for a handle and a value, not for an owner. Otherwise the declaration is EXTERNAL02, which is IN10 for a library.
5. *Contract.* `signatures/inputs/external` makes it as for a function. The receiver has a rule of its own (`subject` is `"receiver"`). It is lent, so it is never kept, and it can be changed only if it is `mut`. A constructor has no receiver, and its result is a new value.
6. *Overloads.* Several constructors, methods or static methods of one name are a `Family`, and one is chosen as for a function. `names/bindings/members` finds the family from its first member, so everything that asks for a member by name is unchanged. Those with a body are the same kind of family. `Overloads` in `typing` holds the receiver or the constructed type for all its candidates.
7. *Use.* `new C(…)` without a body is a `Call` of the external operation and no construction in core. `x.m(…)` is a `Call` with the receiver as first input. Both ask the one contract, also for a condition and for what is not supported yet.
8. *Storage.* A handle is one opaque value: no fields, copied without a hook, no release, `===` only with `identity`. `ClassLayout` names the category, so a target knows that the form is its own. A value has the fields of its text, and each has to be a number, a text, a truth value, a handle, such a value or a type parameter. An owner has a release, also if nothing in it has one.

The statements about the receiver have the subject `"receiver"`. It needs `escapes` if it is lent: if it is `mut`, or if the class is not copied implicitly. If its result is a function or a type parameter that can come from the receiver, `escapes` is `"result"` as for every input. A method of a handle or a value with a loan of its receiver as result, such as `name(): borrow<string>`, is EXTERNAL02, because the loan would lead into a copy. There is one exception, as for an unsafe method of a raw pointer in Rust: the loan leads to memory with an address of its own. `Allocation.header(): borrow<H, this>` is right if `escapes` of the receiver is `"result"`, the source `this` is written and `requires.text` says how long the memory lives and what else may use it. So every use is acknowledged with `unsafe`. The checker still follows the variable with the handle and refuses a temporary that ends too early. With `requires: "nothing"` the declaration stays EXTERNAL02.

**Type parameters of a class.** An operation of `Deque<Camera>` is closed with the arguments of the class and its own, in the same way (above, "Type parameters"). `signatures/relations/crossing` answers for each argument whether the library can be given it: by the fact `takes` of its parameter, and for a class of a library in the argument also by the arguments of that class. A static argument, and `void` or `never` as the result of a function, always can. What cannot is LINK10 at the call.

A reader can also describe a class for the types that the library names, as one class without type parameters for each choice of types, with the types in its name: `Box_string` for `Box<string>`. The frontend sees nothing special in it.

**Interfaces in the head.** The methods of the class supply the requirements, as in every class. A supplier needs no acknowledgement and no list of values, because a call through the interface could not show them: otherwise the declaration is EXTERNAL02. A type argument with a bound, a value of the interface and a cursor in a loop work as for a class of the program. Where a delivery or a generic function needs a function with a body, `typing/bodies/forwarding` makes one that calls the external operation with its own inputs. So a backend sees an ordinary instance. The contract of the supplier is checked with the types of that instance, and what it cannot keep, such as an input that no function may fail in, is LINK10 at the place that asks for the instance.

`new C(…)` of a class of a library without a constructor in its description is CALL05, or LINK10 if constructors were left out. It has no constructor of its own accord, as a class of the program has. A member that is not described is FIELD04, or LINK10 if it was left out: an omission with an `owner` has the name `Owner.member`, that of a constructor is `constructor`, and that of an operator is `operators.add`, as in the text of a class. A method with the name `add` is something else.

**Fixed inputs.** Keep the digits of a number through the [interface](11-interface.md). Read the digits at the marker directly. A target with a floating value writes the decimal that gives it back. Keep an exponent as written. A point or exponent requires a floating type. The literal reader handles extreme exponents just as for a written number, without expanding them. `signatures/inputs/external` checks that each listed value fits the input or one of its members (EXTERNAL02). In particular, a list containing only `true` is valid for a truth value. Read numbers with `types/domains/numbers` at the width of the parameter. Use all the digits of an integer, also at 64 bits. Round a fraction once in its floating type.

`typing/calls/externals` compares a known argument with the list by the equality of its type. For texts, numbers and truth values, use only what typing knows from the source of the body without running a function. This includes a literal, a local constant with such a value and a folded expression like `comptime(1 + 1)`. A module read or an answer that needs evaluation, such as `comptime(get())`, stays unknown here even if evaluation has already finished. Neither the order of declarations nor the module of the constant changes the check. An unknown argument and a value outside the list give EXTERNAL03. An omitted overload uses the same comparison to rule out a known argument. An unknown argument cannot rule it out. A list still prevents taking the function as a value or using it for an interface requirement.

**Omissions.** The known types of omitted inputs are private aliases in the text of the module. Resolve their right sides like every other type. Keep each declaration for its omitted input. In a described module a type alias with no item is such a declaration. It introduces no name, even inside that module. `typing/calls/omissions` compares them with the arguments before an overload is chosen. The choice itself does not know them. `Overloads` names every omission that the choice has to ask: those with the name of the function, method or constructor, and for an operator those of the classes of both operands, also if a class has only the omission. If no class has the operator and no omission fits, the operand is refused as without the omission.

**Loading.** A `.d.ts` file does not say what a package does while it is loaded. The rule is in section 12.

**The same answer every time.** A cache is valid for the same content of the libraries, profile, versions of the tool and of this interface, and request.

## 10. Files and tests

| File in compilers/shared/src | Owns | Excludes |
| --- | --- | --- |
| source/conditions | Reader evidence of absence, obligation or an explicit condition, distinct from missing evidence | comparing contracts |
| source/facts | `Fact` as a union, one class for each row of section 4, and the names of their values | careful values |
| source/items | the ids of a project with their names and statements, what was left out, and where the text of each id begins, for the `item` of an IN10 | the meaning of a statement |
| project/descriptions | the form of an answer, the text of a module, the place of each id | meaning of a fact |
| typing/calls/omissions | whether a call could mean something that was left out | the choice of an overload |
| signatures/inputs/runtime | Validate the declared types and effects of runtime operations | Selecting a provider or a runtime implementation |
| signatures/inputs/categories | the category of each library class, whether its head and fields agree, and its device representation when one is declared | layout |
| signatures/relations/crossing | which types a library can be given for a type parameter | functions as inputs: `signatures/descriptions/callbacks` |
| typing/bodies/forwarding | the body of a method of a library that supplies an interface | |
| signatures/headers/applied | the contract of one application, from that of the declaration and the types that are given | the statements |
| signatures/descriptions/callbacks | which functions a library gets through an input or its result, and whether the statement about their calls permits it | the calls inside of the program |
| signatures/relations/places | the parts of a result in the order of its declaration, with a number for each input of a function | statements |
| signatures/inputs/supply | whether the inputs of an external operation can give every loan of its result, for a declaration and an application | bodies: verify checks those |
| signatures/inputs/bounded | The signature of an operation with a fresh or receiver region | Where the token is used |
| signatures/relations/providers | The native declaration that each source contract binds, and the comparison of the two | Choosing the provider for a target |
| program/assembly/requests | Each statement of `attr` with its declaration, member or parameter, once | What a statement means |
| program/assembly/native | The native statements of the source as contracts | Reading a platform library |
| program/assembly/machine | Checks each machine action of a finished body: collection forms, arity and the orders of an atomic call | Which action an expression selects |
| program/assembly/native-evidence | Statements written in source, as the same typed evidence that a platform reader gives | Whether the evidence suffices |

`signatures/inputs/external` makes the contract of an operation and does not know who stated a fact. `source/external` holds the finished contract. Group the timing of calls, and the device, runtime and result callback facts of an operation before constructing its one contract. Carry the platform class facts together into the class form.

| Test | Shows |
| --- | --- |
| invented libraries in the form of .NET, Rust and Mojo with every row of sections 4 and 7, on an invented target that runs on JavaScript | the same contract covers all targets independently of the installed readers |
| for each fact: a program that is allowed and one that is forbidden, used directly, as a function value and through an interface; and the case without a statement | a fact is used on every way, and silence is never permission |
| selected against full description | section 2 |
| two versions of one library; the same library installed twice; a row for an old version | identity |
| every contradiction and every double or unknown row | IN10 |
| programs that would be unsafe if a statement or a check were missing | that they stay refused |
| in each backend: a small library of its platform, described, compiled and run | the reader of the platform |

## 11. What is built, and what a target needs

**Shared checks.** The frontend checks the identities, declarations and facts above. This includes owners, generic classes, closed and static arguments, `takes`, interface suppliers and the callback rules of section 9. The presence of a form in the contract does not imply that every platform reader produces it.

**Limits.** An input-thread requirement and a foreign callback outside the single owned case in section 9 give LINK10 at use. This includes a missing call policy. Transferring a value under a `Send` bound does not prove that a callback can run on the receiving thread ([part 9](09-concurrency.md#6-threads)).

| Reader | Scope |
| --- | --- |
| [JavaScript](https://github.com/tsoniclang/tsonic/blob/main/compilers/js/design/lld/06-libraries.md) | TypeScript declarations, including Node types, handles, data values and callbacks on the program thread. |
| [Mojo](https://github.com/tsoniclang/tsonic/blob/main/compilers/mojo/design/lld/06-libraries.md) | Module functions with a supported signature from `mojo doc`. A library struct or a coroutine needs a native file. The reader states the program thread for described calls. |
| .NET and Rust | The platform rules and examples above specify requirements. They make no claim of a complete reader. |

A reader leaves out what it cannot describe with the available facts and gives a reason. New facts require a checker rule before they can authorize a use.

## 12. Loading, errors, and measurements

1. **Loading a library of the platform**, also a package that a native file imports. Most of them do nothing that can be noticed, and none says so. So what a library of the platform does while it is loaded is outside the promises of the language. In return: it is loaded before `main`, in the order of the platform; it cannot reach the program at that time, because the program has given it nothing; an error while loading ends the program before `main`; an import of types alone, and a description, load nothing; which libraries are loaded follows from the imports and not from what the output leaves out. For native files and shared libraries the strict rule stays, also for what they import.
2. **A closed type for unknown values**, for `any` and `object`: `Unknown`, in [part 15](15-iteration-and-async.md), section 6.
3. An error of a library becomes an `Error` with a text. A program cannot ask which kind it was.
4. Not designed: inference of type parameters for associated types.

**Measured with prototypes:**

Size of an answer for .NET, for a program that uses files, `HttpClient` and `System.Text.Json`, with 53 spelled names:

| Description | Types | Members | Text |
| --- | --- | --- | --- |
| everything that can be reached | 299 | 5146 | 336 KB |
| only members that are spelled | 61 | 224 | 18 KB |

Finding them took less than 0.1 s. The time of the check itself is not measured.

**Measured for JavaScript** with the types of the 57 modules of Node. Each exported function and class was built in a program once, with the smallest number of inputs:

| Works | Refused with a reason | Needs an object, a function or a list |
| --- | --- | --- |
| 494 | 34 | 314 |

"Works" means that it was built and that the link names an export. Of the 494, 7 are in the types and not in the installed Node, for example `StatsFs` of `fs`.

## Attributes

A marker item uses only the [facts of part 27](target-access/27-attributes.md#described-markers).
Its import supplies a name for a directive. It provides no callable operation.
