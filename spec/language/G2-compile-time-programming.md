# G2 — Compile-time programming

**Tsonic · Frontend specification**

[Language foundations and group index](G0-language-foundations.md)

**Specializing a function means preparing it for particular inputs. Evaluating a function means running it.** You can do the first while compiling and leave the second for later.

| Written request | What is required before execution |
| --- | --- |
| Type or generic argument | Resolve a type or a declared exact value. Do not execute an ordinary initializer to find a better type. |
| `comptime<N>()` | Read the single value represented by a type argument. |
| `comptime(expr)` | Evaluate the enclosed computation. |
| `comptimeif(condition)` | Evaluate that condition and select the applicable source arm. |
| `unroll(sequence)` | Expand the finite static sequence for separate checking of each iteration. |

Ordinary calls, conditions and loops stay ordinary. An optimizer is free to improve them without changing any answer in this table. There is no automatic specialization on the values of ordinary arguments.

## 1. Specialize the function using generics

```ts
function readSamples<N extends uint32>(
    microphone: Microphone,
    gain: float32,
): FixedArray<float32, N> {
    const samples = new FixedArray<float32, N>();
    for (let index: uint32 = 0; index < samples.length; index++) {
        samples[index] = microphone.read() * gain;
    }
    return samples;
}

const first = readSamples<4>(mic, liveGain);
const second = readSamples<8>(mic, liveGain);
```

```text
                     readSamples<N>
                            |
             +--------------+--------------+
             |                             |
     N = 4, result length 4        N = 8, result length 8
             |                             |
       (mic, liveGain)               (mic, liveGain)
             |                             |
         4 live reads                  8 live reads
```

`N` determines the result type and loop bound. The microphone, gain and actual samples are ordinary data. Every successful call performs its own reads in order. A second call with `<4>` does not reuse the first recording. Even `readSamples<0>(getMic(), getGain())` evaluates both arguments once, left to right, although the loop performs no reads. Specialization does not mandate a separate machine-code copy, forced inlining or an unrolled loop for every size.

An annotation on the whole function would not tell us **which** inputs determine its shape. The generic arguments and their uses already tell us. Conversely, `scale(signal, gain)` needs no generic argument just to multiply two values. The compiler may optimize a known gain without forbidding a live one.

### When must a generic argument be exact?

- `T extends uint32` by itself is a **type constraint**. The constraint limits the admissible types. It does not by itself request a static value. Neither the name `N` nor a `const` type parameter changes that.
- A **value use** requires one definite value. Examples are the extent in `FixedArray<float32, N>` and reading `N` as a constant with `comptime<N>()`. Reject `readSamples<uint32>`, `readSamples<4 | 8>` and `readSamples<never>`: none selects one count.
- Exactness is part of the callable contract, including when required by a body. Preserve it through forwarding, imports and re-exports. For example, the result `FixedArray<float32, N>` in G1 exposes the requirement even without a body. A signature that drops a required condition cannot stand in for the original.
- A generic caller can pass on its own dimension `K` before the final number is known. Each concrete specialization must supply one value **where a selected operation needs it**. G3 gives the equality and inference rules.

### From a generic argument to an expression

```ts
function lastIndex<N extends uint32>(): uint32 {
    const count = comptime<N>();
    if (comptimeif(count === 0)) {
        compileerror("An empty array has no last index");
    } else {
        return count - 1;
    }
}

const last = lastIndex<4>();
```

`N` already works directly in a type such as `FixedArray<float32, N>`. To use it in arithmetic, `comptime<N>()` reads the value `4` supplied by the specialization. It takes no runtime input. Writing a bare `N` in an expression would refer to a variable, possibly an unrelated one. Never silently reinterpret that variable. If the needed value is already available as `samples.length`, just use it.

### Do not lose the requirement when passing a function

```ts
function plain<N extends uint32>(): uint32 {
    return 1;
}

type AcceptsEveryWidth = <N extends uint32>() => uint32;
const general: AcceptsEveryWidth = plain;
```

`general<4 | 8>()` is valid: `plain` never needs a single count. Assigning `lastIndex` to `AcceptsEveryWidth` is invalid. It needs **one** count and rejects zero, even though a printed TypeScript signature could look identical. A direct alias of `lastIndex` keeps those requirements.

### A requirement may depend on another argument

```ts
function index<Use extends boolean, N extends uint32>(): uint32 {
    if (comptimeif(comptime<Use>())) {
        return lastIndex<N>();
    } else {
        return 0;
    }
}
```

The exported contract says: `Use` must select one Boolean. `N` must satisfy its type constraint. **Only when `Use` is true** must `N` select a single positive integer. Attaching an unconditional “exact” flag to `N` would reject valid calls.

| Call | Required answer |
| --- | --- |
| `plain<0>()` | Valid; returns one. |
| `lastIndex<0>()` | Reject: zero has no last index. |
| `lastIndex<4>()` | Valid; returns three. |
| `index<false, 0>()` or `index<false, Choice>()` | Valid; returns zero without asking for a last index. |
| `index<true, 0>()` or `index<true, Choice>()` | Reject: zero or no single count. |
| `index<boolean, 4>()` | Reject: the static branch has no single answer. |

Here `type Choice = 4 | 8`. The same answers must follow after forwarding or importing. A plain signature such as `<N extends uint32>() => uint32` cannot distinguish `plain` from `lastIndex`. The checked export in G0.5 must. A caller choosing a static branch needs its checked condition; a caller asking to **run** the function while compiling needs the computation too.

## 2. Require an expression to run while compiling

```ts
function factorial(n: uint32): uint32 {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}

const count = comptime(factorial(5));
const batch = readSamples<typeof count>(mic, liveGain);
```

`count` is exactly `120`, not just an arbitrary `uint32`. The type query `typeof count` carries that exact result into the generic argument list, so `batch` has 120 elements. There is no new grammar for putting arbitrary expressions between angle brackets. The very same `factorial` can run normally on a runtime input.

| Expression | What must happen |
| --- | --- |
| `comptime(factorial(5))` | Evaluate the call now, including its ordinary parameter and recursion. |
| `readSamples<4>(mic, liveGain)` | Fix the size now. Read the microphone later. |
| `float32(count) * liveGain` | Convert the known `uint32` explicitly. The product with a live `float32` gain is still a runtime operation. |
| `comptime(float32(count) * liveGain)` | Reject: evaluation needs the live gain. |
| `comptime(readSamples<4>(mic, liveGain))` | Reject. Specialization does not permit a live microphone read during compilation. |

### An explicit boundary, not a search through initializers

```ts
const ordinary = factorial(5);            // Ordinary uint32.
const exact = comptime(factorial(5));     // Exact uint32 value 120.
const alias = exact;                      // Preserves the static value.
const widened: uint32 = exact;            // Exposes only uint32.
const invalid = comptime(ordinary);       // Reject: a live binding.
```

Only `exact` and its unchanged direct alias here supply an exact width through `typeof`. `comptime(ordinary)` cannot reach backwards and run the initializer a second time or change how that binding was declared. Put the request around the computation itself. A broad annotation deliberately forgets the narrower guarantee.

- Inside an explicit evaluation, use literals, supplied static arguments, eligible checked definitions, selected platform facts and immutable scalar results of explicit static requests. Direct immutable aliases preserve those facts. A mutable slot, ordinary computed binding or live object is not an input, even when optimization could predict its contents.
- Local parameters and variables **of the computation being evaluated** can be used normally. In `comptime(factorial(5))` this includes `n` at each recursive call. In contrast, `function f(n: uint32) { return comptime(n); }` is invalid: `n` is an ordinary parameter outside that request. Calling `f(5)` cannot repair the definition.
- An exact declared result is a fact about the type, not permission to run, duplicate or remove an operation. For `declare function readSensor(): true`, `const seen = readSensor()` performs a live read. `comptime<typeof seen>()` can read the type’s single value without invoking the sensor; `comptime(readSensor())` cannot read a live sensor. The original call remains.
- Known operands do not force later operations to be static. `count * liveGain` without conversion is a numeric type error even when the gain is known. The exact result `120` still belongs to `uint32`.

A literal directly in a type slot needs no extra evaluation: `readSamples<4>` states the width. An ordinary `const width = 4` uses G1’s default numeric domain; it is not a request for an exact `uint32`. This distinction also controls compile-time versus live bounds failures (G3.4).

The two forms ask different questions. `comptime<typeof value>()` needs an established singleton **type**. `comptime(value)` needs an eligible **input**. Neither an ordinary binding initialized with a literal nor a broad annotation is an extra route into static execution. Even a singleton signature may supply a type fact only after G0's callable promise has been established. A speculative overload, recursive assumption or unchecked assertion is not such a fact.

### Exact types do not come from implicit execution

```ts
declare const literal: "4";
const ordinary = 2 * 2;
const label = `${ordinary}`;
const bad = comptime<typeof label>();
const good = comptime<typeof literal>();
```

Here `literal` denotes an independently declared constant of type `"4"`. The first request fails: multiplication in an ordinary initializer has a numeric result type, not an established singleton. A live template cannot follow that binding backwards, perform the multiplication and supply a singleton by a different route. The second request reads a type fact. A template may use already established singleton inputs under its specified substitution rules, never execute the producing calls. Keep all live expressions and their effects. An optimizer may still fold the computation after checking.

A static decision cannot supply its own evidence, directly or through the effects of a recursive call. For example:

```ts
type Cell = { value: string | int32 };
function visit(cell: Cell, again: boolean): void {
    if (typeof cell.value === "string") {
        if (again) visit(cell, false);
        const saved = cell.value;
        if (comptimeif(comptime<typeof saved extends string ? true : false>())) {
            cell.value = int32(1);
        }
    }
}
```

Reject this circular demand. With no write, the refinement survives and selects the write. With that write possible, the read is no longer known to be text and the conditional type selects the other arm. Neither assumption can justify itself. `again` is an ordinary parameter: passing `false` does not specialize the body at that value.

Move `const saved = cell.value` **before** the recursive call and the selection is independent: it uses the type of the saved value, not a static read of a live field. In both versions the request is for the Boolean answer to a type question. `comptime(saved)` would instead try to read live data and is invalid in both. Recursion itself is permitted. A separate established type or effect can also break the dependency.

### What can run, and what may come back?

A required evaluation can run deterministic checked code on available inputs. Local variables, loops, recursion and mutation of private temporary storage are allowed. The computation cannot read or modify live state, call an unknown implementation or depend on the ambient clock, filesystem, network or arbitrary compiler-host execution.

```ts
class Cell { value: int32 = 0; }

const bad = comptime(new Cell());                  // Reject: object identity.
const good = comptime(defaultvalue<Point>());      // A pair of int32 values.
```

Only a result fully described by its **value** can cross into execution: scalars, text, absence and copyable aggregates or alternatives composed entirely of eligible values. `Point` is G1’s struct. Two uses can receive independent copies. A `Cell` would require deciding whether executions share an object or construct a fresh one. Neither behavior follows from evaluating a constant. Reject objects with identity, closures, addresses, borrows and live resources, including when hidden in a field. To obtain a fresh cell, construct it at runtime using computed data.

Use the same arithmetic, evaluation order, handlers and cleanup as at runtime. An uncaught source failure, a request to read a live value or an ineligible result is a source error. A missing required environment fact blocks the request and identifies the missing input. A compiler limit reached before an answer is a **resource diagnostic**, not evidence that the source is invalid. None permits silently postponing the request until runtime. A typed quotation (section 5) identifies a declaration; it never executes that declaration as part of selection.

A platform fact must come from the **selected compilation environment**, not the computer running the compiler. `comptime(sizeof<Point>())` needs the actual selected layout. Reusing an answer from a platform with different layout is invalid.

### Bound compiler work, not source meaning

Explicit requests prevent accidental promotion. They do **not** guarantee small builds. For example, a generic call can request another specialization at a different width on every step:

```ts
function descend<N extends uint32>(): void {
    const count = comptime<N>();
    if (comptimeif(count !== 0)) {
        const next = comptime(count - 1);
        descend<typeof next>();
    }
}
```

`descend<3>()` requires checking widths 3, 2, 1 and 0. In contrast, `factorial(3)` uses one ordinary function with different parameter values. Neither example mandates a machine-code copy per call.

| Independent limit | What it must bound |
| --- | --- |
| Evaluation | Work, live temporary storage, result size and call depth during required evaluation |
| Specialization | Distinct substituted declarations, growth of their type arguments and depth of dependent requests |
| Expansion | Total expanded work across nested `unroll` requests, not just each loop’s length |

Bound the total work for a compilation, not just each request in isolation. Count a repeated reference to the same checked specialization as reuse, not a new variant. Recursive references to an established signature are not requests to execute its body. A circular request needing its own still-unknown result cannot justify that result.

Stop before exceeding a configured bound. Report the exhausted resource and the source request chain, without a partial answer, a runtime fallback or a guessed type. Use deterministic accounting independent of optimizer settings and warm caches. Limits are compiler policy, not extra source annotations or a guarantee about final binary size.

## 3. Choose code and reject invalid specializations

```ts
function chooseWidth<Wide extends boolean>(value: int32) {
    const wide = comptime<Wide>();
    if (comptimeif(wide)) {
        return int64(value);
    } else {
        return value;
    }
}

const narrow = chooseWidth<false>(input);
const wide = chooseWidth<true>(input);
```

`narrow` is `int32`; `wide` is `int64`. The choice is static even though `input` is dynamic. A target can share machine code only if it still provides these distinct typed results. Passing the broad type `boolean` would not choose a branch.

An ordinary `if` checks both arms even when its condition is a known Boolean. `comptimeif` explicitly requests evaluation of its condition and selects which arm contributes to the specialized body and result type. Merely calculating a Boolean is not the same request. It must occupy the whole condition of an `if` or conditional expression. Put a dynamic test inside the chosen arm, not in `comptimeif(flag) && ready`.

```ts
function tileCount<Width extends uint32, Tile extends uint32>(): uint32 {
    const width = comptime<Width>();
    const tile = comptime<Tile>();
    if (comptimeif(tile === 0)) {
        compileerror("Tile size must be positive");
    } else if (comptimeif(width % tile !== 0)) {
        compileerror("A tile must divide the width");
    } else {
        return width / tile;
    }
}

const tiles = comptime(tileCount<32, 8>());
```

`tiles` is `4`. `tileCount<32, 0>()` fails with the first message without evaluating a remainder by zero. `tileCount<30, 8>()` fails with the second message even without an enclosing evaluation request. The selected specialization itself is invalid. The guard ensures exact division of unsigned integers under G1.1.

`compileerror` requires a known message. It rejects a selected specialization; it is not a catchable throw. A dynamic test cannot make the diagnostic conditional on runtime data: both paths must be valid, so a selected `compileerror` in either path rejects the specialization.

### What gets checked, and when?

| Stage | Required check |
| --- | --- |
| Form the declaration, including both arms | Check syntax, bindings, declaration shape, permitted marker positions, and direct type errors decidable from the written types and literals alone. Do not instantiate another generic or run an expression to perform this check. |
| Select a static arm | Resolve the condition. Only the selected arm requests substitutions, operator capabilities, required evaluations and `compileerror` diagnostics. Check its ownership and control flow. Only its result contributes to the selected return type. |
| Check an ordinary runtime condition | Check both possible paths, including required specializations, safety and cleanup. Optimizer predictions cannot discard one. |

```ts
function example<Enabled extends boolean>(): uint32 {
    if (comptimeif(comptime<Enabled>())) {
        return tileCount<32, 0>();
    }
    return 0;
}
```

`example<false>()` is valid. `example<true>()` selects the invalid tile size. Even with literal arguments, discovering this error requires a **specialization request**, not merely forming the declaration. The same distinction applies to a discarded `comptime(expr)` request. A compiler must not diagnose a speculative evaluation of that request.

Conversely, putting `misspelledFunction()` or `const value: uint8 = 256` in the same arm invalidates the declaration for **both** calls. The first lacks a binding; the second fails direct literal fitting. Neither requires calling, instantiating or evaluating anything. If a requirement depends on an unresolved generic choice, export the condition, not an unconditional failure or a guessed success.

## 4. Iterate with a distinct type at each step

```ts
type RecordPair = Struct<{ id: uint64; label: string }>;

declare function write(value: uint64): void;
declare function write(value: string): void;

function writePair(pair: RecordPair): void {
    for (const field of unroll(fieldsof<RecordPair>())) {
        write(pair[field.name]);
    }
}
```

The first call selects `write(uint64)` for `id`; the second selects `write(string)` for `label`. A loop variable with type `"id" | "label"` would lose that correspondence. This is why compile-time iteration is more than a performance hint. Writing two calls by hand works for one record, but a generic writer would silently miss a newly added field.

- `fieldsof` denotes the complete stored fields of a closed aggregate in declaration order. `keyof` alone supplies neither storage identity nor order and can include getters and methods. A G1 operator selector is not a field or an ordinary key. Looking up a field does not invoke a getter. An open index signature is not a finite inventory. Reject a request when the complete field list is unavailable; do not return an empty list. Declaration order says nothing about byte offsets.
- `unroll` requires a finite static sequence in the iterable position of `for…of`. It cannot promote a live collection. Preserve order, perform no iterations for an empty sequence, and keep runtime control flow and calls in the body. A fixed bound on an ordinary loop is not a request to expand it.
- If a programmer only wants a type assembled from known keys, ordinary mapped types already express that. No separate type-construction syntax is needed.

### Same shape, different order

```ts
type IdFirst = Struct<{ id: uint64; label: string }>;
type LabelFirst = Struct<{ label: string; id: uint64 }>;
```

A writer visiting `fieldsof<IdFirst>()` visits `id` first. A writer visiting `fieldsof<LabelFirst>()` visits `label` first. A structural match does not choose an order. For an ordered request use the **selected aggregate declaration** after substitution. A simple alias preserves that declaration. If a structural type, union or imported signature supplies no unique ordered declaration, reject the ordered request rather than using object enumeration, sorted names or target layout. An ordinary value supplied to a writer does not change which declaration its static input selected.

The two writers may share generated code only if their output order remains correct. This is not a reason to make every ordinary object type nominal.

## 5. Identify a declaration without invoking it

```ts
class User {
    constructor(readonly name: string) {}
}

attribute<User>()
    .property(user => user.name)
    .add(() => new DisplayName("Full name"));
```

The language distinction is **quotation**, not the particular attribute builder. The selector names the property on its own parameter. The quotation identifies the constructor, selected overload and arguments without calling it. A name string, a property on an unrelated object or an eagerly constructed instance is not equivalent.

Use a direct expression when the operation needs an actual value or storage location. An ordinary callback remains executable. Only a declaration explicitly requiring a quotation has this meaning.

### A member name may denote multiple declarations

```ts
interface Reader {
    read(offset: uint32): uint8;
    read(key: string): string;
}

attribute<Reader>()
    .method(reader => reader.read("version"))
    .add(() => new DisplayName("Read by key"));
```

The selector identifies the string overload, not the numeric one or the whole overload set. `keyof Reader` gives only `"read"`. Selecting by the last signature also fails if the declarations are reordered. Use the same overload selection as for a live call. No receiver is created, no argument is evaluated at runtime and no `read` is performed. A selected method declaration is stable; a writable callback field can identify a field, not a fixed implementation of the callback. Reject an ambiguous selector.

**Scope:** the selector has one parameter. Select its direct member, or use a direct call on it to distinguish an overload. A bare method group cannot select among several signatures. A quotation has zero parameters and names one call or construction. Both forms are synchronous. Parentheses and a block containing only a single return of that same expression do not change selection. Reject extra statements, indirect receivers, nested returns, an unrelated captured subject and bodies whose selection requires running code. This is not a restriction on ordinary callbacks.

Metadata arguments must be valid for their selected declarations and known when required. A live read such as `readSensor()` does not become constant by being quoted. A target may map the selected declaration to its own metadata format, but must not run the selector, select the overload again or silently discard a required attribute.

## 6. Which inputs belong in generics?

```ts
type AudioFormat = { readonly frames: uint32; readonly channels: uint32 };
type AudioBlock<F extends AudioFormat> =
    FixedArray<FixedArray<float32, F["channels"]>, F["frames"]>;

type Stereo = AudioBlock<{ frames: 256; channels: 2 }>;
```

`Stereo` describes 256 frames with two channels each. The format is a type with two exact fields, not a live configuration object. `AudioFormat` gives both written field literals `uint32` context under G1. Naming that literal shape before passing it gives the same result. Replacing either field with `typeof` an ordinary binary64 binding does not.

| Input | Decision and reason |
| --- | --- |
| Types | Use `<T>`. No value of `T` is needed to describe its type. |
| Type constructors | Pass the generic declaration, as in `Twice<Box, int32>` (G5). This forms a type; it neither constructs a box nor evaluates a call. |
| Exact integers, Booleans and strings | Accept a single representable literal in a value use, e.g. `<4>`, `<false>` or `<"row">`. The corresponding broad type does not choose a value. |
| Fixed configuration | Project the necessary literal fields from a type as above. Do not infer a frozen object, getter result or object identity from a structural type. |
| Functions | A known eligible function can be called inside `comptime(expr)`. Pass ordinary callbacks as values. `typeof double` and `typeof halve` may be identical, so neither identifies a particular implementation. Use a typed selector for declaration metadata, not a function type as a function pointer. |
| Other values | Arithmetic during evaluation can use native scalar types. Giving every possible floating-point bit pattern, object, closure or resource a generic identity is not required here. Keep live data in ordinary parameters. |

## 7. What stays out

| Candidate | Reason and replacement |
| --- | --- |
| Separate compile-time assertion and warning language | A known condition plus `compileerror` expresses required failures. For a type-only check, `type Require<T extends true> = T` works already. A warning policy is not a validity rule. |
| General type construction or a second type query language | Use indexed access, `typeof` in type position, mapped and conditional types. These do not replace field inventory or a selected overload. |
| Enumerating every method, general syntax macros or runtime reflection | Selecting one overload and visiting stored fields require neither arbitrary code generation nor inspecting live objects. Selecting is **not** enumerating. Generating a service from every overload would be a distinct requirement, not something `keyof` solves. |
| An attribute framework in the language | Libraries define builders and attributes. The non-executable, typed selector and constructor request are the language part. |
| A universal layout calculator | Field selection is a source decision. Physical layout is a platform input, never inferred from declaration order. |

**Next:** [G3 · Dependent types and shapes](G3-dependent-types-and-shapes.md)
