# G5 — Higher-kinded types

**Tsonic · Frontend specification**

[Language foundations and group index](G0-language-foundations.md)

A generic parameter `T` stands for a **type**, like `int32`. Sometimes the part we want to vary is `Box` in `Box<int32>`. That is a **type constructor**: it takes a type and produces a type. A parameter that accepts such a constructor is called **higher-kinded**.

This is different from a class constructor. It forms a type; it neither creates a value nor runs code.

## 1. Pass the container separately from its element

```ts
import type { TypeConstructor } from "@tsonic/types";

type Box<T> = Struct<{ item: T }>;
type Row<T> = FixedArray<T, 4>;

type Twice<F extends TypeConstructor<1>, T> = F<F<T>>;

type Nested = Twice<Box, int32>;
type Tile = Twice<Row, float32>;
```

| Request | Meaning |
| --- | --- |
| `Twice<Box, int32>` | `Box<Box<int32>>` |
| `Twice<Row, float32>` | `FixedArray<FixedArray<float32, 4>, 4>` |
| `Twice<Box<int32>, int32>` | Reject. The first argument is already a completed type. |
| `Twice<FixedArray, int32>` | Reject. The element type alone does not fix the extent. `Row` explicitly fixes it. |

The alias `Row` uses ordinary generic syntax. We do not need an extra notation for partially applying a constructor. G3 still checks the length. No array has been allocated or filled.

## 2. Keep a relationship across operations

Suppose a library lets the caller convert the elements of a container twice. Intermediate element types change, but both conversions must use **the same container operation**. A generic parameter for a completed input, such as `Box<int32>`, cannot by itself say “apply that same constructor to `boolean` and then `string`.”

```ts
type MapFor<F extends TypeConstructor<1>> =
    <A, B>(source: F<A>, convert: (value: A) => B) => F<B>;

function mapTwice<F extends TypeConstructor<1>, A, B, C>(
    map: MapFor<F>,
    source: F<A>,
    first: (value: A) => B,
    second: (value: B) => C,
): F<C> {
    const middle = map<A, B>(move(source), first);
    return map<B, C>(move(middle), second);
}

function mapBox<A, B>(
    source: Box<A>,
    convert: (value: A) => B,
): Box<B> {
    return { item: convert(move(source.item)) };
}

const answer = mapTwice<Box, int32, boolean, string>(
    mapBox,
    { item: 5 },
    value => value > 0,
    positive => positive ? "yes" : "no",
);
```

The first call selects `Box<int32>` to `Box<boolean>`. The second selects `Box<boolean>` to `Box<string>`. Here `answer.item` is `"yes"`. `mapBox` works on an owning element by transferring the actual field, not copying it. A function restricted to copying elements cannot satisfy this unrestricted mapping contract.

**`F` does not supply `map`.** The programmer passes an ordinary function with a checked signature. No implementation is searched for, no constructor value is passed and no method is added to the container. The function argument itself is real. Keep the calls, ownership transfers, effects and possible failures. A type alone never promises how many times an arbitrary implementation invokes a callback.

## 3. What the checker must know

The **kind** of a parameter describes what can fill it. The only new case here is a named constructor taking a fixed number of ordinary type arguments and producing one type.

- `F extends TypeConstructor<1>` uses the resolved language declaration in a generic parameter constraint. The count is a positive integer literal, the **arity**. It is not a runtime number, a structural interface or a request to execute a function. A same-named declaration cannot grant this capability.
- Supply the constructor explicitly as a type argument, or forward an already checked constructor parameter of the same kind. Do not solve backwards from the shape of an applied type. A bare constructor is not a completed type in a value position.
- Check the argument count and kind where the constructor is supplied and each time it is applied. A slot asking for an unrestricted type cannot be filled by a constructor that needs an exact width, another constructor or a more restrictive input. Count declared slots, not a convenient subset obtained by guessing defaults.
- After substitution, apply the ordinary rules for the resulting type, including access, absence, transfer, defaults and exact dimensions. A constructor argument does not discharge any of these requirements. G0’s callable substitution rule still applies.
- Keep the constructor declaration and ordered arguments through aliases, imports and exports. While generic, retain the application `F<A>`, not a guessed object shape. Once applied, use the normal type of the result. No extra nominal wrapper is created.

An ordinary type slot ranges over admissible value types, not call-only modes such as `Out<T>`. A restriction on **forming** an application differs from a restriction on using its result. `Box<T>` can store an owner; this does not make the resulting box copyable. A constructor that must know a single exact dimension just to form its result cannot fill an unrestricted slot. Recheck any order, release, lifetime and callable obligations at the actual applications, including both intermediate applications in `mapTwice`. Equal normalized result types do not let one constructor lend another its guarantees.

```ts
type Pair<L, R> = Struct<{ left: L; right: R }>;
type ApplyBoth<F extends TypeConstructor<2>, T> = F<T, T>;

type Coordinates = ApplyBoth<Pair, int32>;
type Wrong = ApplyBoth<Box, int32>;       // Reject: Box takes one type.
type Ignore<T> = int32;
```

`Coordinates` is `Pair<int32, int32>`. The same application rule accounts for one or two slots; there is no separate binary-constructor feature. `Ignore<string>` and `Ignore<boolean>` both produce `int32`. Consequently, equal results do **not** establish equal arguments. This is why the compiler may substitute a supplied constructor but must not guess one by looking at its result.

### What the frontend must preserve

For `Twice<Row, float32>`, the generic definition contains a constructor parameter of arity one and two nested applications of that parameter. At the use, the argument is the actual `Row` declaration, not the string `"Row"` or an instance of a class. The result is a four-by-four value array. Importing `Row` under a different name must produce the same answer. Supplying `Pair` instead fails at the constructor argument, before any expression could execute.

## 4. What stays out

| Candidate | Why it is unnecessary here |
| --- | --- |
| Implicit implementation search or automatic derivation | `MapFor` states the required operation and the caller supplies it. Nothing makes every constructor mappable. |
| Type-level lambdas, placeholders or automatic partial application | A named alias such as `Row` fixes the other inputs explicitly. |
| Arbitrary higher-order kinds or equivalence proofs between type functions | The examples need constructor parameters with ordinary type slots, not abstract constructors taking other abstract constructors. |
| Runtime type objects, reflection or mandatory code duplication | All constructor applications are type facts. They require neither runtime inspection nor a particular code generation strategy. |

[Return to the foundations](G0-language-foundations.md)
