# Calls, types and specialization

[Compiler guide](../README.md) / Write Tsonic

A call answers three separate questions. Which declaration applies, which concrete body can run, and what happens to the arguments? The first two are covered here. [Ownership](ownership.md) explains the third.

## Classes and receivers

```ts
class Ramp {
    position: float32;
    step: float32;

    constructor(position: float32, step: float32) {
        this.position = position;
        this.step = step;
    }

    next(this: mut<Ramp>): float32 {
        const sample = this.position;
        this.position += this.step;
        return sample;
    }
}
```

A class has nominal identity in the type system. Initialize fields in its constructor. Fields are public by default. `private` restricts access to the class. `readonly` permits one initialization. A method reads its receiver by default. An explicit first `this` slot can request exclusive or owned access. Call `ramp.next()` without an extra positional argument. Static functions have no instance receiver.

Named functions have fixed positional parameters and explicit result types. An arrow may obtain missing types from one unambiguous callable expectation. A named function or typed arrow can be passed as a value. A call through a function parameter has a known signature even when its actual implementation is supplied later.

## Overloads and inference

```ts
function tag(value: int16): int32 { return 1; }
function tag(value: uint16): int32 { return 2; }

function choose(): int32 { return tag(uint16(7)); }
```

`tag(7)` alone is ambiguous here. Both nondefault integer types fit equally well. Each overload has a body. Changing only the result, ownership mode, origin or parameter name cannot distinguish two overloads.

1. Resolve the accessible family, arity and explicit type arguments.
2. Match established inputs, including narrowed types and static components. Delay bare literals and contextual arrows until their input types are known. Repeated generic parameters must agree.
3. Check constraints. An exact fit is better than union inclusion or delivery to a declared interface. A fitting default literal type wins over other fitting types.
4. Require one candidate that survives comparison across all arguments. Source order and the desired result cannot resolve a tie. Check ownership, access and obligations for that selection.

For `combine<T>(left: T, right: T)`, either `combine(1, n)` or `combine(n, 1)` can infer `uint32` from a `uint32` binding `n`. A choice made in an open generic body remains selected during specialization.

## Generic types, aliases and interfaces

```ts
type Twice<F extends typefn<1>, T> = F<F<T>>;
type Nested = Twice<Box, int32>;
```

Given a one-parameter `Box`, `Nested` expands to `Box<Box<int32>>`. Transparent aliases preserve the underlying type. `typefn<1>` constrains the arity of a supplied type constructor. A two-parameter constructor needs a one-parameter alias fixing one slot before it fits here.

```ts
interface Shape { area(): int32; }

class Tile implements Shape {
    area(): int32 { return 4; }
}

function measure<T extends Shape>(value: T): int32 { return value.area(); }
function read(value: Shape): int32 { return value.area(); }
```

| Form | What checking establishes |
| --- | --- |
| `implements Shape` | The class explicitly claims the interface and supplies the required public method with matching access and signature. |
| `T extends Shape` | The generic body can select a declared requirement. A concrete application supplies the implementation. |
| `T extends Drawable & Resizable` | Both declared sets of requirements must hold. Intersections belong in constraints. |
| `value: Shape` | Different implementations can arrive at runtime. Closed interface delivery records the exact requirement-to-entry slots. |

The [geometry project](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/geometry.ts) returns either a square or a rectangle through a common interface. The target follows the checked slots. Arbitrary member lookup and `dyn` are outside this path.

## Operator slots

Only binary addition, subtraction, multiplication, division and remainder have user slots. Define a public static method on a participating operand declaration. It receives two read parameters in written order.

```ts
// Inside the Stereo class, with float32 fields left and right
static [operators.add](a: Stereo, b: Stereo): Stereo {
    return new Stereo(a.left + b.left, a.right + b.right);
}
```

The corresponding `a + b` identifies that declaration. In [Mix](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/mix.ts), `output += sample` also writes the result back to a single selected location. A second slot combines a shared stereo snapshot and a value.

## Static parameters and fixed storage

```ts
import { FixedArray, Fin } from "tsonic/collections";

function render<N extends comptime<uint32>>(ramp: mut<Ramp>): FixedArray<float32, N> {
    let block = new FixedArray<float32, N>();
    for (let i: uint32 = 0; i < N; i += 1) block[i] = ramp.next();
    return move(block);
}

function sampleAt(block: FixedArray<float32, 128>, index: uint32): float32 {
    const bounded = Fin.from<128>(index);
    if (bounded === null) return 0;
    return block[bounded];
}
```

`render<128>(ramp)` fixes the extent. Its body runs when called. A typed boolean or integer static argument can come from a literal, an enclosing static parameter or a suitable named constant. Equal typed values such as `128` and `0x80` share the specialization. Static dimensions can also be inferred from nominal inputs.

`FixedArray` carries its element and extent as type arguments. A fixed array can move between owners. The checker rejects both implicit and explicit copies. The example uses zero initialization for numeric storage. A no-argument construction can also initialize booleans to false and absence-bearing elements to absence. For explicit elements, supply the exact count, as in `new FixedArray<int32, 3>(2, 3, 5)`. Ordinary unsigned indices are bounds checked. `Fin.from<128>` returns absence for 128 and above. A present `Fin<128>` carries the proof for that extent. [Full ramp source](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/ramp.ts)

## Required evaluation

```ts
function square(n: uint32): uint32 { return n * n; }
const extent: uint32 = square(8);
type TileSamples = FixedArray<float32, extent>;

function width(): uint32 {
    return comptime(square(8));
}
```

Module constants require a value at check time. Inside a body, `comptime(expr)` makes a specific request. Ordinary calls remain runtime operations. Each concrete instance resolves its own dependent requests. An open template describes a body. Its concrete entries describe executions the target can select.

Eligible requests can use immutable known inputs, selected functions and methods, recursion, loops, evaluator-local writes, fixed arrays and nominal products. Runtime parameters, mutable runtime storage and external effects cannot supply required values. The executed path matters. The evaluator accounts for steps, active frames and storage, and can suspend while a needed body is prepared. A target reads the resulting typed constant through the [frontend API](frontend.md).

[Overload rules](../../spec/current/GENERICS.md#overloads) · [Mandatory evaluation](../../spec/current/GENERICS.md#mandatory-evaluation) · [Next · Ownership and origins →](ownership.md)
