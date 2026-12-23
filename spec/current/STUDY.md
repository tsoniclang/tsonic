# Design study and portability review

**Question:** can one strict language use familiar TypeScript syntax, describe
safety and computation once, and avoid making every target implement a
second source checker? **Conclusion:** yes as an architecture. It requires
more than labeling syntax. Preserve selected operations, actual grants,
ordered exits and exact static values. Native support for every combination
is **not** established. The difficult cases below have explicit admission
experiments, not promises or source-level exceptions.

## 1. Method and limits

Local observations dated 2026-12-20: Rust 1.98.1 (2024 edition), .NET SDK
11.0.100 / runtime 11.0.0, Linux x64, Node 26.13.1. Some managed experiments
used C# to produce CIL; runtime metadata tests used Reflection.Emit. A C#
diagnostic by itself says nothing definitive about the CLR. The Mojo
checkout is Modular revision `2b47eeef01`; cited local paths are relative to
`Mojo/`. Its declarations, implementation and negative compiler tests were
examined. No local Mojo compiler was available. Online manuals describe
design precedents, not a version guarantee for the checkout.

The observations are small handwritten experiments. None is a Tsonic build,
a cross-platform benchmark or proof of complete backend behavior. The
[required observations](TESTING.md) specify independent tests to repeat using
the actual product. Evidence and decision are different columns of the
argument: a compiler accepting an unsafe program is often the reason
Tsonic must check it.

## 2. Language and compiler boundaries

A TS-shaped parser can distinguish `new Point`, ordinary calls, computed
static members, decorator positions, explicit receiver parameters, generics,
`using` and `F<T>` without new tokens. It cannot decide who owns a value.
Take `let count: int32 = 0; advance(count);`. One parameter signature grants
exclusive access; another only a read; a third obtains an independent value.
The syntax and numeric representation can be identical. Type a call before
deciding its access, not by patching the result of a different checker.

Retain the distinctions between scanning, syntax, binding, type formation,
selection, flow and consumers. These are independent questions, not a reason
to inherit a specific implementation. Delegating to a TypeScript checker,
whether directly or through a custom SDK entry, gives another checker
authority over application types, bindings and checked answers. Adding
a second semantic answer would violate single ownership. An earlier test
provides a candidate example, not authority to keep another language.

A second public IR would have to duplicate origin mappings, overload
identities and source locations even for a documentation client. A bare AST
would make every backend rediscover them. Store a single checked source
with private flow and dependency graphs. Rust's region analysis demonstrates
why facts at control points matter; its choice of a particular intermediate
language is not a prerequisite for using liveness. Tsonic has no shared
optimizer, instruction ABI or binary format requiring another public tree.

- [TypeScript: decorators and legal placement](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html)
- [TypeScript: resource declarations and scope](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-2.html)
- [Rust compiler guide: regions and liveness](https://rustc-dev-guide.rust-lang.org/borrow-check/region-inference.html)

## 3. Ownership is a system, not three keywords

Use Mojo's value ownership, access conventions and symbolic origins together.
An ordinary argument is a read, not a copy or silent take. A mutable argument
temporarily excludes conflicting paths. Transfer is explicit for a named
nonimplicit owner. The same conventions apply to receivers. A loan returned
from either of two parameters depends on both; the selected value is dynamic,
its possible backing sources are statically bounded. A move of a view does
not move its backing buffer.

| Study case | Observed result | Consequence |
| --- | --- | --- |
| Value vs identity | Two Rust value copies independently held 4 and 5. Moving a Box preserved its address; converting Box to Arc in a separate probe changed it. | Distinguish identity, aliases and stable physical address. No automatic sharing or guarantee of pinning. |
| Reborrow and possible origins | Rust accepted a shorter child loan followed by parent update; overlap failed E0499. A write to a possible origin while the selected result remained live failed E0503. CLR accepted duplicated editor storage and two writes. | Maintain exclusive authority and all possible parents in the frontend. CLR addressability is not safety. |
| Field and array splits | Distinct struct fields worked on both. Rust rejected two direct constant array projections with E0499. A small fixed pattern worked. For indices 2 and 65000 of a 65536-element array, `split_at_mut(65000)` and two accesses produced 42,71; inspected optimized x64 body contained two loads and two stores, no call. | Preserve distinct fixed paths. A split at actual boundaries can avoid code proportional to length. Repeat for nested loans and release builds; do not generalize to user indexers. |
| Ordered origins of a returned pair | Rust rejected swapped independent lifetimes; CIL ran the reverse as 17,3 instead of 3,17. Rust accepted early projection before an unrelated write in a case where retaining the complete view conflicted. | Preserve per-path origins, never reorder effectful projections. A legal scoped representation requires a real path-sensitive lowering. |
| Stored references | CLR rejected a managed reference field on an ordinary heap class (TypeLoadException). Direct IL on a byref-like outer containing a managed reference to a view wrote 71; a corresponding C# declaration failed CS9050. A generic heap slot could not automatically house every view. | Compute transitive storage bound per instantiation. Select valid byref-like layouts, not universal heap objects or source-level C# restrictions. |
| Returned closures | Rust borrowed return, mutation and explicit transfer ran; escaping a local failed E0597. A .NET constrained call on a byref-like reader ran with result 7. | Capture origins and invocation authority are part of the callable contract. A heap delegate is not a representation for every closure. |

Mojo source cross-checks: `test/mojo-parser/exprs/call_emission_errors.mojo:321`
distinguishes sibling fields from aliasing. `stdlib/std/collections/array.mojo:734`
checks a constant index but returns a loan tied to the array. This is **not**
evidence of independently mutable element origins. `stdlib/std/collections/string/format.mojo:83`
uses multiple origins and `stdlib/std/collections/span.mojo:330` derives
subviews. `test/mojo-parser/closures/closure_interior_origin_errors.mojo:46`
covers interior conflicts. Required next Mojo experiment: compile two
simultaneous constant element grants, including a returned nested view,
and a sibling write after the other's last use. No unchecked origin cast
as a substitute for that experiment.

- [Mojo ownership](https://mojolang.org/docs/manual/values/)
- [Mojo reference lifetimes and origin unions](https://mojolang.org/docs/manual/values/lifetimes/)
- [Rust: splitting borrows of subobjects](https://doc.rust-lang.org/nomicon/borrow-splitting.html)
- [.NET byref-like restrictions in C#](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/ref-struct)
- [.NET managed execution and CIL metadata](https://learn.microsoft.com/en-us/dotnet/standard/managed-execution-process)

## 4. Where Mojo's default is not the source rule

**Destruction timing.** A lock acquired to protect a call may have no further
syntactic reads. Last-use destruction could unlock before the call. Name-bound
observable cleanup is lexical. Loan duration remains use-sensitive. Rust Drop
and .NET scoped disposal printed `mark work finish cleanup returned` normally
and `mark work cleanup returned` on early exit. Mojo documents early
destruction and mechanisms to extend lifetime. Its `stdlib/std/utils/lock.mojo:135`
uses scoped entry/exit. Require explicit scope preservation for observable
cleanup, not a no-op read that an optimizer can remove.

**Construction.** In `test/mojo-parser/ownership/ownership_eh.mojo:295`,
failure before, between and after field initialization distinguishes partial
from whole destruction. A later field can be initialized before an earlier
one. In a Node control assigning b before a, three failing runs produced
nothing, then b, then whole/b/a. Thus a single count of the first N fields
is invalid. Require exact installed paths. The declared whole order and the
order of rollback before completion are separate decisions.

**Moving fields.** A Rust value without Drop admitted extraction and
restoration. Adding Drop gave E0509 even when the field was restored.
A prepared replacement worked with `mem::replace`. That does not solve
`take(old); computeUsing(old); restore`. A viable source backend must retain
a complete logical owner at all required exits, e.g. separately owned
parts during a proved hole and explicit whole cleanup at the actual exit.
Prove failure, reassembly, no double drop and no extra stored discriminant
before claiming that case. Do not insert a dummy, reorder effects or
weaken the rule. Mojo's `test/mojo-parser/ownership/ownership.mojo:752`
has a field-transfer/restoration precedent.

**Obligatory completion.** A transaction may have no honest default.
Mojo requires consumption or transfer for such a value. Rust accepted
abandonment in a probe; managed code allowed a second completion after
failure. Both can encode correct calls. Neither supplies this source
guarantee automatically. The terminal method consumes on entry. A nested
obligation cannot remain live when that method fails.

- [Mojo automatic destruction](https://mojolang.org/docs/manual/lifecycle/death/)
- [Mojo named terminal operations](https://mojolang.org/docs/manual/lifecycle/explicit-destroy/)
- [Rust destruction scopes](https://doc.rust-lang.org/reference/destructors.html)
- [Rust move-out restriction for Drop types](https://doc.rust-lang.org/error_codes/E0509.html)

## 5. Shared access, concurrency and suspension

A mutex is not a general license to mutate any object. Use the Rust-style
coupling of data and guard. Mojo's local `stdlib/std/utils/lock.mojo`
establishes a scoped lock, not the entire data-coupled contract. Its
`stdlib/std/memory/arc_pointer.mojo:147` establishes ownership accounting;
counting does not synchronize payload access.

| Counterexample observed | Why the source contract matters |
| --- | --- |
| A CIL-backed helper returned a managed reference to a protected field, then wrote after the guard released. | Address lifetime exceeded permission lifetime. Track the grant all the way through views and callbacks. |
| .NET Lock and Monitor admitted same-thread reentry. Rust try_lock refused a second grant; ordinary Rust lock does not specify a recoverable reentry error. | Check definite reentry statically. The actual lock provider needs owner-aware failure, distinct from contention. No generic lock wrappers on normal field access. |
| Rust allowed Cell transfer but not sharing, rejected Arc<Cell> transfer, accepted Arc<Mutex<Cell>> transfer and sharing, rejected Mutex<Rc> sharing. | Keep Sendable and Shareable distinct. Never infer either just from a reference count or a lock. |
| Rust Arc/Weak and a single-threaded .NET explicit count released once. An intentionally reachable managed object still resolved through a GC weak reference after logical release. | Weak upgrade must depend on positive strong count, not memory reachability. Race test the zero transition separately. |
| Rust accepted a reference across await and rejected a Send future with a live synchronous guard. C# rejected kept references/scopes with CS9217/CS4007; an owned 42 survived suspension. | Use one conservative source safety rule, independent of target permissiveness. Include cancellation and cleanup uses. |

Mojo `stdlib/std/runtime/_asyncrt.mojo:561` records an outstanding check
around task origins in the examined revision. Do not assume a device
transfer trait is equivalent to safe CPU sharing. On JS, a native
asynchronous function and a synchronous lock promise different progress
and cleanup. A single-thread smoke test cannot establish concurrent safety.

- [Rust Send and Sync](https://doc.rust-lang.org/nomicon/send-and-sync.html)
- [Rust mutex: locking and reentry](https://doc.rust-lang.org/std/sync/struct.Mutex.html)
- [Rust Arc and payload thread safety](https://doc.rust-lang.org/std/sync/struct.Arc.html)
- [.NET Lock behavior](https://learn.microsoft.com/en-us/dotnet/api/system.threading.lock?view=net-11.0)

## 6. Numeric and alternative representation

The representation choice must preserve the *operation*, not just its
printed type. These experiments have exact integer and bit boundaries:

| Input | Observed | Decision |
| --- | --- | --- |
| 2147483647 squared modulo 2^32 | Node ordinary multiplication then signed coercion gave 0; `Math.imul` gave 1 | Use a genuine low-word multiply. |
| 9007199254740993 | Rust, .NET and Node lost one through binary64; native unsigned 64 and BigInt retained it | No 53-bit limit or Number staging. |
| 9223372586610589697 → binary32 | Direct Rust and .NET returned 9223373136366403584. Both via binary64 and Node `Math.fround(Number(value))` returned 9223372036854775808. | Preserve the exact source and round once. Tests must include halfway neighbors, not just powers of two. |
| (16777216f + 1f) − 16777216f, where f denotes binary32 in this explanation | In Node rounding only the end gave 1, rounding each step gave 0 | The selected intermediate precision is observable. |
| Generic pair alternatives | Rust enum and .NET union probe returned exact/family matches true/true, false/true, false/false. C# union constructors for the three value arms included boxing. | Pattern selection can expand over known cases. Do not infer that CIL needs boxing, or that source semantics require a tag on every value. |
| Zero versus absence | Rust Option and .NET nullable preserved present 0 instead of selecting fallback −1 | One empty arm, explicit presence check. |

Mojo `docs/site/manual/types.mdx:313` and `stdlib/std/builtin/simd.mojo:1068`
are precedents for fixed-width operations. `stdlib/std/utils/variant.mojo:945`
and `stdlib/std/collections/optional.mojo:440` support closed alternatives
and presence. They do not prove code quality for overlapping generic cases
or all exceptional arithmetic. The Tsonic fixed default and overflow policy
come from the source contract, not machine word size.

- [ECMAScript numeric operations, including BigInt width operations](https://tc39.es/ecma262/multipage/numbers-and-dates.html)

## 7. Generic computation without an unbounded proof language

- Idris vectors demonstrate the real value of indexing a type by length.
  General dependent elimination, equality proofs and reduction of arbitrary
  programs would change the checker considerably. Here two free dimensions
  are equal only by binding or exact substitution. `Index` carries a checked
  fact; it does not prove two indices unequal. This intentionally cannot
  derive algebraic identities of symbolic shapes.
- Mojo distinguishes parameter values from ordinary arguments. A function
  with a static length can still read a microphone. A compile-time evaluator
  must never perform those reads. Rust static contexts also distinguish
  required calculation from ordinary optimization. Tsonic chooses explicit
  requests and deterministic ceilings instead of specializing every literal.
- With type constructors, kind-check the head first. A fixed-arity alias
  such as `PairWithText` can fill a unary slot; trying to infer the head
  from its expanded result is unsound for non-injective aliases. Haskell's
  richer synonym and kind machinery is a useful comparison, not required
  to substitute a named head in a checked template.
- Mojo explicitly declared conformance is a closer fit than structural
  matching. Arithmetic slots must select one ordinary method before lowering.
  Direct and reversed multiplication need not both exist.

| Experiment | Result and limitation |
| --- | --- |
| Two bounds on a generic nested wrapper | Rust and .NET returned 9; removing a required bound failed E0599/CS1061. Pre-substituted wrappers test the concrete representation, not native HKTs. |
| Row times column | Rust and .NET computed 11; reversed Rust order failed E0369. Static borrowed functions suffice once the checker selects an operation. |
| 2x3 times 3x4; mismatched dimensions | Rust and .NET produced rows [38,44,50,56] and [83,98,113,128]. Invalid shape rejected E0308/CS1503. This does not require runtime dimension tests. |
| Two reads at width 4 followed by width 8 | Rust and .NET first samples 1,5,9; total reads 16. Node two width-4 calls gave 1,5 with count 8. Width 1024 twice gave 2048 actual reads on all three. |
| Zero extent | Rust and JS empty arrays worked. CLR loaded InlineArray(4) and rejected InlineArray(0) with TypeLoadException. Select a true zero-element semantic layout, not a dummy element or assumed physical zero size. |

Mojo `stdlib/std/collections/array.mojo:217` uses a static length;
`docs/site/manual/metaprogramming/comptime-evaluation.mdx:44` excludes
environmental effects. Its typed array and constructor application examples
are evidence for concrete layouts, not a Mojo higher-kinded lowering.

- [Idris dependent vectors](https://docs.idris-lang.org/en/latest/tutorial/typesfuns.html)
- [Mojo type and value parameterization](https://mojolang.org/docs/manual/parameters/)
- [Mojo compile-time evaluation](https://mojolang.org/docs/manual/metaprogramming/comptime-evaluation/)
- [Mojo explicit trait conformance](https://mojolang.org/docs/manual/traits/)
- [Rust const parameters](https://doc.rust-lang.org/reference/items/generics.html)
- [Rust constant evaluation](https://doc.rust-lang.org/reference/const_eval.html)
- [GHC: type synonym applications](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/liberal_type_synonyms.html)

## 8. Foreign code

A local Rust 2024 wrapper called Linux libc `abs` via unsafe extern. The
equivalent .NET 11 wrapper used P/Invoke. Both returned 42 for −42 and
absence for minimum signed 32-bit input without passing the latter to C.
Removing the Rust unsafe scope failed E0133. The .NET call did not itself
require that acknowledgement. The Mojo checkout demonstrates this exact
symbol in `docs/site/manual/c-ffi.mdx:37`. There is no equivalent implicit
provider for JS. A native precondition must be acknowledged **and** true;
making a whole module trusted loses the call site needed to audit it.

- [.NET native binding guidance](https://learn.microsoft.com/en-us/dotnet/standard/native-interop/best-practices)

## 9. Admission decisions

Implement the source semantics, not the least common denominator of target
syntax. A source program may be valid even when a target is not ready.
Do not claim a target complete from its easiest case.

| Family | First JS evidence required | Rust admission risk | Mojo admission risk | CIL admission risk |
| --- | --- | --- | --- | --- |
| Values, moves, identity | Independent copies; identity after move; no ownership monitor | Observable address conversions | Ownership of reference handles | Struct copies and class aliasing |
| Grants, views, closures | Real alias on return, mutation and throw, no proxy | Drop-bearing partial move; split lifetimes | Independent array origins and nested mutable subviews | Deferred or heap-stored byrefs; unsafe capture erasure |
| Destruction and sharing | All exits and logical weak upgrade | Panic vs ordinary source error | Last-use destruction before source exit | Logical release vs GC and recursive locks |
| Transfer and suspension | Real provider and cancellation behavior | Retained guards and detached borrows | Task-origin and transfer guarantees | Frame storage and close order |
| Scalars and unions | Exact midpoint probes and equal physical alternatives | Exceptional arithmetic | Format behavior and case selection | Layout, boxing and zero extent |
| Generics and shapes | No runtime type factory; ordinary effects repeated | Legal source after substitution | Concrete HKT and overload lowering | Non-type parameter specialization |
| Interface values | Two suppliers, one checked slot, no object search | Borrowed versus owned receiver lifetime | Fixed method signature and concrete release | Value receiver mutation without accidental boxing or copying |
| External operations | Real registered provider, absence case | Unwind and lifetime assumptions | Exact ABI and retention | Pinning, error and callback lifetime |

These are tests to run at each target's admission, not workarounds and
not four implementations proposed for this phase. No hidden boxing,
heap lift, dynamic dispatch, wrapper or extra validation is justified
merely by a backend gap.
