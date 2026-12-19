# Host language contract

**Scope.** TypeScript as checked by the selected TSTS compiler, plus explicit
source declarations with Tsonic meaning. The compiler is authoritative even
when a spelling looks like a familiar intrinsic. This is a representation
contract, not a list of constructs which can be emitted everywhere.

## Ordinary TypeScript

| Family | What must remain observable | What Host must not do |
| --- | --- | --- |
| Files and modules | Original text, file identity, ranges, import/export kind, resolution, package identity where supplied, side-effect imports, declarations, cycles and augmentation | Inline imports, infer a module by path suffix, compute a runtime startup plan |
| Names and declarations | Aliases, shadowing, declaration merging, overload sets, private names, access modifiers, type and value namespaces | Select a name by matching text or collapse distinct declarations of equal type |
| Types | Written type node and the checker answer for the exact use; literals, unions, intersections, tuples, readonly/optional/rest, predicates, generics, constraints, indexed access, mapped, conditional, template and utility types | Reimplement type algebra, reduce open generics to guesses, pick an ABI, synthesize a union representation |
| Flow | Type at the occurrence before and after guards, writes, joins and captures, when supplied by the checker | Assign one narrowed type to a symbol globally, re-prove dataflow or change an actual test into an assertion |
| Calls and construction | Original callee, receiver, selected signature at this use, substitution, arguments in written order, spread, omissions, optional calls, tagged templates and construction | Rerun overload resolution, insert defaults, flatten argument effects or invent missing operands |
| Objects and storage | Exact property or element use, computed key, read/write directions, contextual types, accessors, methods, index signatures, destructuring, binding patterns | Treat an accessor as a field, replace an access with a load, infer addressability from type equality |
| Execution | Short-circuiting, sequencing, assignment and update position, loops and labels, exceptions, cleanup, iterators, generators, async suspension, closures, classes, decorators and initializers | Build a scheduler, state machine, capture conversion, cleanup graph or executable intermediate language |
| Syntax-only information | Comments and directives via source text, parentheses, source names, authored spelling, type-only constructs, ambient declarations and assertions | Delete source because it is erased at execution, or execute it because it is present in the tree |

The table illustrates preservation, not an exhaustive syntax switch. For
example, compiler-supported JSX remains JSX under the selected source
configuration. A new ordinary node that requires no Tsonic rule needs no
Host release merely to transport it. Syntax the compiler rejects retains
its original diagnostics.

### Specific semantic boundaries

- A type assertion, non-null assertion, definite-assignment assertion or
  satisfies clause remains a compile-time construct. Non-null assertion
  changes the checked view, not the runtime value. A nullable expression
  asserted non-null does not acquire a guard, throw, conversion or default.
- A type query is not a runtime typeof expression. A runtime typeof,
  instanceof, membership check, explicit conversion, optional chain,
  nullish coalescing expression or user-written throw stays observable.
  Wrapping a call in an assertion does not erase the call.
- Null and undefined remain distinguishable in source syntax and checker
  answers under the actual options. So do an absent property, an omitted
  argument and a supplied undefined expression. A later native absence
  policy is not a rewrite of source facts.
- A union retains the written arms even if the checker simplifies its type.
  A discriminating property is a real property. A branch comparing it is
  real code. No synthetic tag, wrapper, common base, boxing policy or
  representation limit belongs in Host.
- A declaration file supplies semantics without creating an execution.
  A class member, default expression or nested function is not called by
  virtue of being present. The original syntax distinguishes them.

## Tsonic extensions

The input is actual source or declaration text plus a typed declaration of
the module's exports. Use the compiler's supported identity fields: module
specifier and, when required to distinguish the source, package name,
version and subpath. Source modules declare primitives, type markers and
call markers. Where a source library supplies virtual declarations, the
compiler's declaration model describes signatures, members, imports and
overloads. A marker classifies an existing declaration; it cannot stand
in for that declaration. A capability identifies a source vocabulary, not a runtime
capability. Require enough identity to select the actual declaration.
Neither user-defined names nor matching signatures opt a declaration in.

A configured export establishes **which declaration** has a meaning. A
reference fact establishes **which use** refers to it. A successful checked
application plus the corresponding typed facts establish **which operation**
is present. These are different questions. A reference alone is not a call.
Do not require call facts from an uncalled reference. Do not treat an
invalid application as an ordinary successful operation.

| Source family | Exact distinction to preserve | Excluded decision |
| --- | --- | --- |
| Primitives | Declared primitive kind, signedness and width when specified, source base, source identity and actual use. Preserve literal text, sign operator, radix, separators, bigint suffix and contextual type. | Machine width, manufactured width for native-sized values, target conversion, rounding via an intermediate host number |
| Value declarations | Explicit struct meaning, field owners, field names, type syntax, declared order, readonly declarations and default-of-type request | Layout, alignment, initialization code, allocation or copying strategy |
| Passing | Formal mode on an actual declaration when supplied. Argument mode and original storage expression on an actual argument. Distinguish by-value, readonly, read/write and write-only initialization. | Replacing an explicit argument with a temporary, adding a parameter convention from its name, proving target definite assignment |
| Ownership annotations | Explicit shared borrow, mutable borrow and move operations at their exact source uses | Region inference, lifetime analysis, borrow checking, move simulation or target safety policy |
| Attributes and selectors | Target type or declaration, full checked builder chain, selector lambda, constructor expression and its selected overload, ordered original arguments | Executing user code, resolving a selector from a string, computing target metadata or deciding platform legality |
| Compile-time forms | Expression versus type request, exact condition of an if or conditional expression, iterable of a for-of | Folding, evaluating or unrolling code |
| Safety forms | Actual value versus type subject, marked expression versus opening statement, selected builder member | Proving safety or lifetime, inserting runtime enforcement |
| Typed and raw pointers | Pointee syntax, supplied mutability, function parameter/result types and authored ABI names; distinct raw identity, pointer operation, arguments and selection state | Address computation, provenance analysis, calling convention selection, pinning, memory safety or layout proof |
| Memory requests | Fixed-array type arguments; declared value, array, field or record descriptors; selected binding, size, alignment, stride or field offset request | Evaluating sizes or deciding physical offsets or platform validity |
| Explicit string surface | Distinct selected string type marker or conversion call and the source operand | Changing every ordinary string, simulating a runtime or charging other expressions for compatibility |
| Imported declarations | Actual selected declarations, their typed relationships and any source annotations supplied through the compiler's public interface | Implementing library semantics, reading binaries, picking a target, interpreting foreign metadata by spelling |

**Identity.** If an export is renamed twice, follow the actual aliases.
In `declare const fake: typeof use; use(); fake();` both calls may have
the same selected signature. Only the actual export or its alias is the
declared operation. A selected builder member also needs its particular
receiver. Never try a different recognizer when required evidence is absent.

**Numbers.** The checker owns ordinary inference. Keep the difference
between a number literal and a selected fixed-width primitive even when the
checker reports the same broad type. An integer written as 9007199254740993
must be recoverable exactly from the source even if a checker value is
rounded. A typed width is not an authorization to parse through binary64,
nor a reason to impose a 53-bit limit. Keep unary minus distinct, including
negative zero. Do not invent an inferred primitive from the token shape.
A source-level restriction must cite the declaration or language rule
which imposes it; physical fit at an output boundary is a different question.

**Field completeness.** An empty field summary is not necessarily an empty
shape. Compare `struct({})` with `struct(({x: field<I>()}))` and
`struct({x: (field<I>())})`. Preserve the original parentheses. Resolve
computed names using the checker's effective key, not an evaluator. Require
one selected field per required property, in authored order. The property
of the actual initializer and a member in the annotated destination can
be different declarations even with equal types; keep both questions separate.

**Value versus storage.** A by-value formal is not an unobserved argument
mode. A reference to a computed element keeps both the receiver and index
expressions exactly where written. If the declared source operation requires
a writable location, use the checked storage answer at that occurrence.
A numeric result of an addition is not a location. Do not claim a property
is a direct storage cell merely because an assignment to it is legal.
Ordinary calls need no synthetic mode rows.

**Metadata versus execution.** For the attribute builder, the type argument
identifies the subject. A quoted construction identifies the attribute
constructor. The selector's checked member is the selected declaration, not
the selector's result type. Do not call the selector, invoke a getter or
execute the constructor to recover metadata. A direct reference operation
takes the existing expression, not a quotation. An ordinary callback with
the same syntax as a selector remains a callback. Preserve the evaluation
of real arguments even when a declaration also has compiler meaning.

**Source positions.** For an operation constrained to a particular source
slot, follow only enclosing parentheses to compare the actual parent and
slot. A compile-time condition must be the condition, not an operand in
it. An unroll request must be the for-of iterable. A zero-argument context
directive must be the first direct statement of its owning list; a value
wrapper is a separate overload. No search for arbitrary ancestors.

**Quotation.** The quoted invocation is a synchronous, non-generic,
zero-parameter inline expression arrow with one applicable call or
construction. The selected builder chain determines whether quotation is
requested. Do not apply this grammar to ordinary functions or to member
selectors. A selector must use its own parameter as receiver. Its exact
allowed body grammar is a separate source decision.

**Memory.** Preserve whether a pointer view denotes a location or a
projection returns a value. Use the base and callbacks from that same
invocation. Preserve extent syntax separately from index and length types.
An element displacement and a byte displacement are distinct. A descriptor,
an explicit address conversion and a keep-alive request stay source operations.
No physical storage, numerical layout or lifetime conclusions follow.

## Completeness and refusal

1. Every accepted ordinary program remains inspectable using the compiler
   contract. A source feature does not need a second Host implementation.
2. For a recognized extension, distinguish a complete fact, a valid optional
   omission, an unavailable answer and an actual source error. Only fields
   guaranteed by the declaration and compiler may be assumed present.
3. If the compiler does not publish a required relationship, first check
   whether the original tree and public queries already express it. If not,
   record the smallest failing source and its missing answer. Reject the
   affected source operation precisely when it is required for acceptance;
   never reject unrelated ordinary syntax or turn unavailable into success.
4. A source library change requires an explicit typed declaration and a
   positive and negative example. An extra fact key in a compiler release
   alone does not create a new language feature. A provider-specific, layout
   or safety fact is not automatically a Host responsibility.

[Detailed binding rules](LLD.md) and [observable cases](TESTING.md) specify
how to decide these boundaries.
