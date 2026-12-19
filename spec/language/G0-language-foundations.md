# G0 — Language foundations

**Tsonic · Frontend specification**

**Define what a program means once. Let each target choose how to make it happen.** The test is whether a programmer can tell the difference using the operations the language permits.

Start here, then read:

- [G1 · Native types and values](G1-native-types-and-values.md)
- [G2 · Compile-time programming](G2-compile-time-programming.md)
- [G3 · Dependent types and shapes](G3-dependent-types-and-shapes.md)
- [G4 · Ownership and references](G4-ownership-and-references.md)
- [G5 · Higher-kinded types](G5-higher-kinded-types.md)

These are source rules, not a claim of compiler support. [Language boundary and notation](../LANGUAGE.md) applies to all six groups. Examples may omit imports and surrounding declarations. Examples marked “reject” are deliberately invalid.

## First milestone: source in, complete typed source out

**Build the frontend first.** It reads the program, resolves names to declarations and records what each source operation means. Its output is the source tree with strongly typed information attached. No parallel instruction language, untyped property bags or target decisions.

Keep the feature set small. A motivating program is not a request to implement every library in that program.

| Group | What the first compiler must represent | Not a new feature to implement |
| --- | --- | --- |
| G1 | Scalar domains, value versus identity, absence, defaults, conversions and selected arithmetic operators | A portable decimal implementation, overloaded assignment or dynamic prototype behavior |
| G2 | Explicit evaluation, static branches and diagnostics, finite typed iteration and declaration quotation | Automatic evaluation, unrestricted macros, reflection or an attribute framework |
| G3 | Fixed extents, equality of dimensions, computed sizes and the bounded-index relation | Built-in matrices, general dependent proofs or a solver for arbitrary predicates |
| G4 | Transfers, loans, locations, initialization, release, unsafe obligations and the origins and duration of access | A collector, allocator, foreign binding generator, scheduler, GPU execution model or thread policy |
| G5 | Passing and applying a named type constructor to ordinary type arguments | Implicit implementation search, runtime type objects or general programming over kinds |

**Scope rule:** add a language distinction only when two programs need different source answers that ordinary declarations and existing rules cannot express. `Box`, `Row`, `MapFor`, `Matrix`, `Job` and `File` get no compiler recognition. Recognized language operations are identified by the selected declarations, never by those examples or incidental spellings. A new backend need is not by itself grounds for a new language feature.

The following steps refine the **same tree**. They are not alternative implementations.

1. **Parse and bind.** Preserve written expressions, declarations, source ranges, order and both arms of static choices. Resolve aliases to actual declarations. A local function named `comptime` remains an ordinary call.
2. **Determine source meaning.** Attach the selected types, applications, operations, access modes and conditions. Resolve static requests needed for concrete uses. Preserve an open generic’s dependence on its parameters. A symbolic condition is different from a missing binding or a failed check. Represent a request for a platform fact explicitly; never invent its answer. If a concrete answer is required but unavailable, diagnose the missing input.
3. **Verify the output directly.** End-to-end means source files through the public compiler to the typed tree and source diagnostics. Check positive and negative examples, direct and imported uses, and inspect actual declarations, not just printed names. A syntax tree alone is an intermediate checkpoint. A failed concrete request must not be presented as a fully checked program.

### A small end-to-end example

```ts
const width = comptime(uint32(2) * uint32(2));
type Row<T> = FixedArray<T, typeof width>;
type Apply<F extends TypeConstructor<1>, T> = F<T>;

function writeFirst(row: BorrowMut<Apply<Row, float32>>, value: float32): void {
    row[0] = value;
}
```

This is a reading of the expected tree, not another file format:

```text
width       explicit evaluation -> uint32, exact 4
Row<T>      fixed array -> element T, extent from width
Apply<F,T>  F takes one type -> application F<T>
writeFirst
  row       exclusive borrow -> Apply<Row,float32> -> FixedArray<float32,4>
  value     float32
  write     stored element of row, index 0 in range, source value
```

Retain both the application the author wrote and the type it denotes. These are two questions about the same source use, not two independently maintained type systems. Each fact must have a definite kind, a typed payload and its originating declaration or expression. A string such as `"array4"` or a freely keyed annotation is not an adequate substitute. Replacing `Row` with `Row<float32>` supplies a completed type, not a constructor. Replacing `BorrowMut` with `Borrow` removes write permission. Removing `comptime` from the calculation loses the exact extent. Each error belongs to the source and has a source location.

**Stop the first milestone here.** No target emission, foreign runtime, device launch, cleanup code generation, layout selection or native performance gate. Later sections describe behavior a future translation must preserve, not work to start alongside the frontend.

## TypeScript notation, not TypeScript compatibility

The original text must parse as TypeScript, with the original token boundaries, tree and ranges. Extensions use ordinary declarations, references, type applications, calls and control structures. There is no source preprocessor. **Compatibility with existing TypeScript programs is not a goal.** The Tsonic checker decides source validity. Neither a TypeScript checker accepting an expression nor JavaScript being able to execute it is a reason to admit it. Conversely, `F<T>` is legal syntax even when the TypeScript checker would reject a type parameter in the role of `F`.

```ts
class Meter {
    value: int32 = 0;
    adjust: (input: int32) => int32 = input => input;
    read(): int32 { return this.adjust(this.value); }
}

const meter = new Meter();
meter.value = 7;                         // Declared writable data.
meter.adjust = input => input + 1;       // Declared strategy. read() now returns 8.
Meter.prototype.read = () => 42;         // Reject: replaces a method.
meter.read = () => 42;                   // Reject: shadows a method.
```

A declaration fixes its members and their kinds. Reject **monkey patching**: adding or deleting members at runtime, changing a prototype, or replacing a declared method. Intercepting arbitrary accesses is also outside the model. A cast, computed key, reflection helper or imported alias grants no exception. A declaration can describe an existing external operation; it cannot install one by claiming it exists.

**Changing data is different from changing a declaration.** `adjust` is a writable field. Its value can change; every replacement must satisfy the same function contract. `read` is a method. A structural view describing it as a writable callback cannot turn it into a field. A checked override in a derived class can participate in dispatch without rewriting any class. For changing keys, use a typed map. None of these operations requires checking at every call whether somebody patched the class.

## 1. One example, three different decisions

```ts
const samples = recordBlock<4>(getMic(), getGain());
submit(move(samples));
```

Here `recordBlock<N>` returns `Owned<FixedArray<float32, N>>` and `submit` consumes it. G2 shows the corresponding value-returning operation without ownership transfer.

1. **While compiling:** establish the element type, exact count, selected operations and transfer of ownership. Reject a later use of the moved binding.
2. **While running:** evaluate `getMic()` and `getGain()` once, in order. A successful recording performs four reads, not one cached read. Only then can the resource be handed off.
3. **On a particular target:** choose storage and calling conventions that keep those facts true. The source requests neither a heap object nor a particular array layout. It does not require a runtime “moved” flag.

A function that only inspects this resource without taking ownership can borrow it instead. Changing a transfer into a borrow is a source change, not an optimization.

## 2. What is fundamental?

| Foundation | What it determines | What follows from it |
| --- | --- | --- |
| Types and selected declarations | Which values are valid, how types are formed and which operation is meant | Numeric domains, type constructors, overloads, generic operations and typed metadata |
| Evaluation and control flow | What runs, in what order, and how it ends | Side effects, conditional execution, failure and cleanup |
| Static inputs and evaluation | Which types and exact values are known before execution | Specialization, fixed shapes and compile-time decisions |
| Values, objects and locations | Whether a use copies a value, refers to the same object or designates storage | Assignment, mutation, reference passing and initialization |
| Ownership and access | Who is responsible, which locations may be accessed and how | Transfer, borrowing, validity of returned views and deterministic release |

Lifetime is a **constraint on when access is valid**, not an extra runtime value. A matrix is a library application of shapes and operators. A GPU entry is a platform use of a function. Neither requires another type system.

## 3. Who decides?

```text
         Source + checked declarations + explicit platform facts
                                   |
                           Tsonic checker
                                   |
              Typed source tree and selected source meaning
                                   |
                 +-----------------+-----------------+
                 |                 |                 |
             JS backend        .NET backend      Other backend
                 |                 |                 |
              Selected platform tools, libraries and execution environments
```

- **Language:** reject an invalid source operation even when a target would accept it. A target that permits aliasing cannot authorize a second owner.
- **Library:** define reusable types and operations using these guarantees. An ordinary identity function cannot enforce a move by naming itself `move`.
- **Platform:** supply facts such as native integer width, actual field offsets, foreign calling conventions and device capabilities. A program asking for such a fact may have a different answer on another platform. A target’s default arithmetic or build mode is not a source request.
- **Target:** implement the selected meaning. Use native validation for platform obligations; do not reproduce the target’s entire checker. A compiler accepting the output does not prove it means the right thing.

These are responsibilities, not a requirement for another intermediate language, runtime descriptors or a common physical layout.

### What the optimizer cannot decide

**Only an explicit source request runs a calculation as part of checking the program.** Reading a type is not executing a function. Literal syntax, a fixed length and the checked result type of a declaration can already supply facts. G2 defines the requests for evaluation, static choice and expansion. G5 uses types, not executions, as inputs.

A compiler may fold an ordinary computation, inline a call or unroll a loop when that preserves the program. None of that makes an argument static, changes an overload, satisfies a type requirement, discards a source error or turns a live failure into a source error. Turning optimization off must not change which programs are valid.

## 4. What must a translation preserve?

| Translation | Valid example | Invalid shortcut |
| --- | --- | --- |
| One source rule, no runtime operation | Check loss of permission after a move while compiling | Delete evaluation of the moved expression or skip release |
| One native operation | Use an exact native integer addition when its result and overflow match | Let a build flag change the answer |
| Several native operations | Keep responsibility for an evaluated argument until the callee takes it | Leak it when a later argument throws |
| Several source facts, one native construct | Use one native reference carrying the required access and duration restrictions | Turn a getter/setter into an address by copying and writing back |
| Specialization or shared code | Use one implementation or several for four- and eight-element blocks | Round the size, box every element, or unroll by mandate |

Preserve **values and precision, object identity and aliasing, selected calls, order and number of observable effects, mutation, failure and cleanup**. Physical addresses, offsets and representation become observable only through a contract that exposes them. Follow that contract when it does.

An eliminated check does not eliminate an operand. `next()!` still calls `next` once. A genuine runtime guard retains its effects. If a call fails, later operands do not run. Cleanup of already acquired resources follows G4.

### Cost is a separate review

1. **Meaning:** would the program observe a different result, effect, failure or lifetime? If yes, reject the translation regardless of speed.
2. **Necessary work:** account for each hidden copy, allocation, box, dispatch, runtime check and release. Do not introduce one merely to mimic JavaScript or encode a static fact. For example, reject a call that requires a unique owner twice; do not insert a runtime ownership counter.
3. **Measured quality:** compare supported hot operations to idiomatic native code with the same guarantees, inputs, target and build settings. Record time, allocations and relevant code-size costs. Sharing code can reduce size while specializing can improve speed. No promise of a globally cheapest implementation, and no permission to hide avoidable overhead.

### How different targets can implement the same rule

These examples illustrate choices, not required translations or claims of backend support.

| Source guarantee | Possible native implementations |
| --- | --- |
| One 16-bit code unit including a lone surrogate | A C# `char` can hold it. A Rust `char` cannot hold every such value; a `u16` can. The selected text operation must remain the same. |
| A copyable two-element array has value semantics | A Rust array or a C# inline value can work. Assigning a C# array reference directly would alias the original. |
| A result may borrow from either input | A Rust lifetime shared by both borrows, a Mojo union of origins, or source-checked access over valid native storage can express the obligation. The programmer specifies one relationship, not three. |
| Exactly one party releases an owned resource | Native scope cleanup may suffice. Otherwise generate cleanup for precisely the interval during which the resource is pending. G4 shows a failure before the recipient starts. |

## 5. What a caller can rely on

A **callable contract** says which calls are valid, what they do and what holds on each exit. It is checked source information, not an extra parameter. Include only what applies:

| Part | Example of what must survive |
| --- | --- |
| Inputs and conditions | Types, value versus object versus location, exact arguments, copying, transfer, valid defaults, selected operations and any unsafe preconditions |
| Result and effects | The result type for the chosen inputs, mutation, which inputs a view may depend on, whether access can be retained and when it ends |
| Normal and exceptional exits | Who owns each resource, which locations are initialized, and what happens if a call fails. When returning an operation, distinguish [failure of the call from failure of the operation](G4-ownership-and-references.md#returning-an-operation-is-not-finishing-it). |

**Derive requirements from checked operations.** An explicit promise must hold for every call it admits. Otherwise infer the relevant conditions and guarantees. Conditions can depend on an earlier static choice: G2.1's `index` requires a single positive width only on its selected `lastIndex` path. A zero-length array itself is valid. A runtime branch cannot excuse an invalid possible use.

A direct alias keeps the contract. Generic substitution applies the same conditions to the substituted inputs. An export includes the checked contract, including inferred conditions and the kinds of constructor parameters (G5). For a static result not determined by the signature, supply its checked computation and the definitions it needs. For an explicitly requested evaluation, supply an eligible checked body. Do not require a runtime-only implementation body merely to call it. A printed TypeScript signature alone cannot recover missing facts. An import or foreign binding needs authoritative evidence for every guarantee it claims.

### An overload is a promise about its implementation

```ts
function flag(value: int32): true;
function flag(value: float64): false;
function flag(value: int32 | float64): boolean {
    return false;
}
```

Reject the definition, even if nobody calls it. The first overload says every successful integer call returns `true`. Fitting the implementation's wider `boolean` is not enough. Otherwise a live result could be false while `comptime<typeof result>()` reports true.

For **each** advertised entry, restrict the implementation's inputs to that entry, including its receiver, substitutions, permitted omissions, defaults and rest elements. Check the actual reachable returns, exceptional exits, access and effects against that promise. The implementation must handle every input the entry admits. A broad implementation signature is not an additional callable entry. Overlapping promises apply to the same executable body; ranking cannot excuse a false promise. Do not assume the running body can see a chosen signature. A body may distinguish inputs only through actual source observations. A foreign declaration instead requires the corresponding authorized contract.

For example, overloads promising `true` for a string and `false` for a Boolean can share a body returning `typeof value === "string"`. The actual test suffices; merely returning an arbitrary Boolean does not. No runtime check is generated to make an invalid overload true.

### When can one function stand in for another?

**Require no more; guarantee no less.** This applies to assignment, callback fields, overrides and every possible dispatch target. Each call allowed by the receiving contract must remain valid with its promised results, effects and exit states. Compare known conditions after substitution. If this cannot be established, reject the substitution rather than guessing equivalence of arbitrary computations. Storing a callback through a writable alias is subject to G1.2’s stronger rule for storage: the holder can both read it and install a new function.

```ts
type Select<T> = (left: Borrow<T>, right: Borrow<T>) => Borrow<T>;
```

In this source function type, either input may supply the returned view; the function may not retain an additional borrow. Those are promises an implementation must meet, not assumptions about an unverified foreign function. A function returning only the left view fits. Used through `Select`, it loses that more precise guarantee. A direct alias retains it. The reverse substitution is invalid: a caller relying on “left only” could release the right owner too early. G4.3 shows the two bodies.

The rule covers methods and constructors exactly as it covers function values. Inputs flow **from the caller into** the implementation, results in the opposite direction. A method that accepts only text cannot implement `put(value: string | int32)`. The same restriction applies to `new (value: string | int32) => Sink`. Check the promises of every accepted entry, not just one matching pair. Neither method syntax nor unused results permit losing a transfer, failure or release obligation.

An inferred requirement can therefore be a public API change. An implementation detail that does not affect the contract need not be exported.

### Runtime type patterns

`is<Pattern>(expression)` asks a Boolean question about the value produced **now**. Import the operation and its type-only wildcard from `@tsonic/types`. No new form of `instanceof` or general runtime type object is introduced.

```ts
import { is, type int32, type _ } from "@tsonic/types";

class Pair<Left, Right> {
    constructor(public left: Left, public right: Right) {}
}

function inspect(value: unknown): int32 {
    if (is<Pair<int32, string>>(value)) return value.left;
    if (is<Pair<int32, _>>(value)) return value.left;
    return 0;
}
```

- A scalar test compares the **actual domain**, not whether today's value would fit. Binary64 `3` does not pass `is<int32>`. Alias spelling cannot change the answer. Absence matches neither a scalar nor a class here.
- A class pattern tests the declared class or an instance derived from it, using the actual substitution **at that class**. An unrelated class with identical public fields fails. Concrete arguments compare by exact source type identity, not assignment compatibility. Never inspect the contents of a collection to infer its type. A named specialization may itself be an argument. A transparent alias does not create a new class or domain.
- Each `_` matches one independently chosen, fixed argument. It is legal only in an argument position of the pattern. It neither means `any` nor asks whether the argument is `unknown`. In the second branch the right-hand type is not known: `value.right = "hello"` is invalid because the argument could be `boolean`. Two wildcards do not imply equal types. A later exact test can refine the same stable observation. Do not leak a captured argument as a freely chosen type. An ordinary class check `value instanceof Pair` establishes the family, not the arguments.
- Evaluate the operand once even when the answer is known. Preserve its effects and abrupt completion. A successful test grants no permissions beyond the observed value's existing access. A failed exact test does not exclude other specializations. No cast, structural inspection, unchecked escape or ownership or lifetime test is implied.
- The testable heads are native scalar domains and declared classes. Do not turn an interface, function signature, free wildcard, unchecked type or structural description into a runtime test. A pattern requiring unavailable target identity must receive a target diagnostic, not a result based on erased identities. An untested generic application alone does not request runtime metadata.

### What a test proves

Narrowing means ruling out alternatives **for a particular observed value**. Establish facts separately on the true and false exits, after effects. This applies to built-in tests, predicates, assertion functions, discriminants, absence, exact values and G3 bounds. Keep only implications established on every path reaching the use.

```ts
function nonempty(value: string | undefined): value is string {
    return value !== undefined && value !== "";
}
```

Reject this explicit predicate. On true the value is a string, but false includes the empty string. A written `value is T` promises both membership on true and exclusion on false within the admitted input. Use a plain `boolean` result for a partial test. Without an explicit promise, only independently established implications may narrow; a Boolean result alone says nothing about the input. A predicate's own claim cannot establish itself. An `asserts` signature must establish the asserted fact on **every normal exit**. A function with an empty body cannot assert a new fact. A real guard or throw still executes; an annotation alone never inserts one.

For a stored value, discard the fact on a possible overlapping write, replacement of an ancestor, invalidation of an element, or a call, callback or suspension that can cause one. Apply this on exceptional paths too. A new getter invocation is a new observation. A saved scalar is independent; a saved object reference may still alias the same mutable field. An unknown effect cannot preserve a fact about storage it could modify. Use G4's actual origins and access rules, not a second notion of aliases.

```ts
class Cell { value: string | int32 = ""; }
function reset(box: Cell): void { box.value = int32(1); }

function read(box: Cell): string {
    if (typeof box.value === "string") {
        const saved = box.value;
        reset(box);
        return saved;
    }
    return "";
}
```

Here `box` denotes an object with a **stored** member. The return is valid; replacing `saved` in the return with `box.value` is not. If the declared view also permits a getter, save a single read **before** testing and narrow that saved value instead.

### Where a contract comes from

A checked definition exports its conditions and guarantees with the selected declaration. A foreign declaration has no body to inspect. Its authorized platform binding must state the corresponding facts for that exact overload, using its actual parameters, result and exits (G4.6). The checker validates the references, modes and consistency. The binding is a requirement on any implementation, **not proof that a native implementation satisfies it**. A provider cannot create native aliasing, retention, copying or performance guarantees by assertion. Even after source checking, a backend needs the corresponding compiler-understood evidence under the [ownership policy](../workspace-agent-policy.md#compiler-understood-ownership). If missing, it cannot realize that contract by assumption.

A parameter type specifies the access being requested. It does not certify that foreign code honors that access. An absent retention guarantee is **unknown**, not “retains nothing.” If a required foreign fact is missing, checking is blocked. If the supplied facts permit retention and the actual owner expires too soon, reject the unsafe use. Do not demand unrelated information or manufacture an answer by inspecting a name, adding a copy or keeping an object alive indefinitely.

### Failure and evaluation order

**A live source failure unwinds to the nearest matching handler.** Unwinding means leaving interrupted operations and scopes, running their required cleanup on the way. This applies to explicit throws, failing integer arithmetic or conversions and out-of-bounds access. It is not absence, a fabricated value or permission to abort. A target without that mechanism must preserve the behavior another way or reject the unsupported operation. Process termination and hardware failure are not source exits.

A failure interrupts **the current operation**, not every enclosing operation by definition. Finish its required cleanup before entering the handler. If the handler recovers, continue with the resulting storage and obligations. Only a failure escaping a call boundary rolls back that call's `Out` installations. A `Ref` write survives; a release already attempted stays discharged. See G4 for these observable differences.

```ts
try {
    send(move(file), items[index]);
} catch {
    recover();
}

items[nextIndex()] = acquireValue();
```

- Evaluate the callee, receiver and operands once in source order where reached. Stop at the first failure. In the call, a bad index releases the already moved file before `recover`. `send` never starts. The old binding stays consumed.
- An assignment first establishes a writable destination, including evaluating its receiver, index and bounds. A bad index prevents `acquireValue()`. Preserve that destination until installation; do not re-evaluate it after the right side. G4.1 specifies replacement and pending results.
- Unwind the innermost region first. Pending operands and partial constructions unwind in reverse successful evaluation order. Completed storage has a fixed cleanup order defined by G4.1, independent of the path that populated it. A cleanup failure never skips another obligation. The first failure remains the one delivered to the handler; retain later cleanup failures in order as secondary failures, only on the failure path. If there was no earlier failure, the first failed cleanup cancels normal completion, including a pending return.
- An explicit `finally` runs before control leaves its protected statement. A throw there also cancels a pending return or joins an already escaping failure under the same rule. Do not allow a `return`, `break` or `continue` to leave a `finally` and silently discard a pending outcome.

### What can escape as a failure?

The thrown expression is evaluated once. If evaluation fails, that failure escapes instead. On success the failure carries the value through cleanup to the handler; ignoring it must not lose a release obligation or a dependent access. Require a **throwable value**: an independently valid, copyable payload with no ownership, required cleanup, slot reference or dependent access, including inside alternatives, fields and captures. Ordinary independent object identity survives. Apply this to explicit throws, imported failures, asynchronous rejection and secondary failures alike. Check at the producer before widening. An unconstrained generic needs this requirement; widening to `unknown` cannot hide an unsafe payload.

```ts
function fail(file: Owned<File>): never {
    throw move(file);
}
```

Reject the throw, and likewise a view of the file. Throwing an independent message instead lets the scope release the file normally. There is no implicit transfer of a resource to an unknown handler.

A `catch` handles the primary failure. Its binding starts at `unknown` with the established escape guarantee; narrow it before use. An unchanged rethrow preserves the same payload and ordered secondary failures. A new throw in the handler starts a new failure. For an implicit failure the payload is an opaque source failure, not a made-up user value. The checked operation identifies the cause (such as bounds, invalid shift, division or conversion) and its originating use. Handlers can catch or rethrow it; this language does not expose a target exception class, message, secondary-list API or portable representation. A handler without a binding can still recover. During required evaluation the same transfers apply; an implicit failure object cannot be exported as a static result.

A rejected source program, a selected `compileerror` and a compiler running out of evaluation resources are not catchable runtime events. G2.2 separates those cases.

## 6. How to judge a proposed feature

1. Give a program that needs the distinction. Can ordinary types, a library or an existing rule already express it?
2. State the valid case and the nearest invalid case. Identify what must be known before execution and what still runs.
3. Identify what two different native implementations may vary and what both must preserve, including on failure.
4. Check the cost against the same native operation. A fast translation that changes behavior and a correct translation with avoidable hidden cost both fail review.
5. Prefer the smallest rule that distinguishes the examples. An unproved source promise is an error. Missing required external information or an unimplemented check blocks completion. Neither permits guessing a fact or adding a hidden runtime substitute. A missing implementation is not a reason to narrow a sound language rule.

Distinguish a **source error**, an **unsupported platform capability**, and a **missing compiler implementation**. For example, an inline-array facility rejecting length zero rules out that representation, not necessarily empty arrays. Never change the program silently to make it compile.
