# Values and control flow

[Compiler guide](../README.md) / Write Tsonic

Tsonic uses TypeScript syntax with its own rules for types, storage and execution. The simplest way to see the difference is to ask what a binding holds and who may change it.

## Modules and names

```ts
// audio.ts
export { balance } from "./levels.js";
export { block128 as renderBlock, sampleAt } from "./ramp.js";
```

A module can declare classes, interfaces, aliases, functions, compile-time constants and contracted external operations. Named imports, named re-exports, aliases and type-only imports preserve declaration identity. An `import type` cannot supply a constructor call, decorator or operation value.

- An **application** selects a module exporting one concrete `main(): void`. A **library** selects one or more roots without an implicit call.
- A module key combines a package instance and module identity. Relative `.js` paths resolve against the logical source directory. Bare names use explicit mappings in the importing instance. Include each required source once.
- Importing a module establishes bindings. There is no module startup code, mutable global state or dynamic import. Helpers in reached modules are checked even when private.
- The default prelude supplies core vocabulary. With the prelude disabled, write imports such as `import { int32 as Word, mut } from "tsonic/core"`. A similarly named local declaration has its own identity.

[Application source](../examples/main.ts) · [Re-exported library](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/audio.ts) · [Project contracts](../../spec/current/LANGUAGE.md#project-and-names)

## The value vocabulary

| Family | Meaning |
| --- | --- |
| `boolean`, `string` | Boolean conditions and text values. Comparisons use strict equality. |
| `int8`, `int16`, `int32`, `int64` | Signed integers with fixed width |
| `uint8`, `uint16`, `uint32`, `uint64` | Unsigned integers with fixed width |
| `float32`, `float64` | IEEE binary floating point with rounding at each operation |
| `null`, `undefined` | Two spellings of one absence case |
| `void`, `never` | No result value, or no normal continuation |
| Classes, interfaces, callables and unions | Named storage and identity, declared method contracts, fixed signatures and closed alternatives |

A literal carries its spelling until a context selects a type. Whole numbers default to `int32`. A decimal point or exponent gives a `float64` default. Binary, hexadecimal and explicit octal integer forms are available. A literal must fit the chosen domain. Assigning the result to a binding fixes its type.

```ts
function bytes(count: uint32): uint64 {
    const stride: uint64 = 4;
    return uint64(count) * stride;
}

function next(x: uint8): uint8 { return x + 1; }
function nextOrFail(x: uint8): uint8 { return checked(x + 1); }
```

At 255, `next` wraps to zero. `nextOrFail` requests an overflow fault. The literal `1` fits the selected `uint8` domain. The already typed `count` needs an explicit conversion even though the destination is wider.

### Arithmetic at a glance

| Expression | Rule |
| --- | --- |
| Integer addition, subtraction, multiplication and negation | Wrap to the selected width by default. `checked` requests overflow checking. |
| Integer division and remainder | Divide toward zero. Zero divisor faults. Under wrapping, signed minimum divided by −1 gives the minimum, with remainder zero. |
| Bitwise AND, OR, XOR and complement | Operate on exactly the chosen integer width. |
| `x << n`, `x >> n` | `n` is a `uint32` below the width. A known bad count is an error. An invalid dynamic count faults. Signed right shift extends the sign. |
| Float arithmetic | Preserve IEEE behavior including signed zeros, infinities and NaNs. |
| Integer to integer | Use destination width and signedness, with wrapping or checked overflow as selected. |
| Integer to float, float to float | Round directly to the requested precision. |
| Float to integer | Truncate toward zero. Nonfinite or out-of-range results fault. |

`===` and `!==` compare compatible scalar values, identity or absence. Ordering requires matching numeric types. There is no truthiness conversion, loose equality, aggregate bit comparison or general unchecked cast. [Precise numeric rules](../../spec/current/VALUES.md)

## Writing backslashes

Use `"q"` for the letter and `"\\q"` for a backslash followed by the letter.
In a source build, `"\q"` reports `SYN11` on the two characters you need
to change. Write a path as `"./tick.js"`. A slash needs no escape.

```ts
export function heading(): string {
    return "C:\\notes\\today.txt\n\uD83D\uDE00";
}
```

The first line reads `C:\notes\today.txt`. The two Unicode escapes produce
one 😀 on the next line. A backslash followed by a physical line break
continues the source string without adding a newline.
[All string escapes](../../spec/current/LANGUAGE.md#quoted-strings)

## Closed alternatives

A union records the possible source types even when JavaScript uses the same carrier for two of them. Test the actual case with `is<T>`.

```ts
function percent(reading: int32 | float64): float64 {
    if (is<int32>(reading)) return float64(reading);
    return reading * 100.0;
}

function size(value: uint32 | null): uint32 {
    return value ?? 4;
}
```

The first return sees an integer. The remainder of the function sees a floating value. A present zero in `size` stays zero because only absence selects the fallback.

- A pattern such as `is<Pair<int32, _>>(value)` accepts any second argument of that declaration. The narrowed result contains actual input alternatives. The wildcard exists only in the pattern.
- A test on `pair.left.value` applies to that stable path. It establishes nothing about `pair.right.value` or a repeated function call.
- A write to the whole slot or a containing field can invalidate the test. A write through the selected payload may leave the case intact. [See the difference](ownership.md#payload-or-whole-slot).

## Bindings, branches and loops

```ts
function sumTo(limit: uint32): uint32 {
    let total: uint32 = 0;
    for (let i: uint32 = 0; i < limit; i += 1) {
        if (i === 2) continue;
        total += i;
    }
    return total;
}
```

Each block has lexical scope. Use `let` for a writable binding and `const` for fixed access. A deferred local must be initialized on every path reaching a read. An arm that returns contributes no state to a later read. Compound assignment reads before it writes.

Conditions require booleans. Short-circuit AND, OR, the conditional operator and coalescing evaluate only their selected operands. Both arms must still check. A loop joins the initial state with the paths that can return to its test. A classic `for` runs the step on `continue`. A `while` goes back to its test. A `break` leaves the innermost loop. A value-returning function must account for every normal path.

### Returning a value across lines

Start the value on the same line as `return`. An opening parenthesis is enough.

```ts
export function within(x: int32): boolean {
    return (
        x >= 0 &&
        x < 10
    )
}
```

Moving `(` to the next line would leave a bare `return` and an unreachable
expression. Source builds report `SYN12` at the opening parenthesis. A
line break inside a comment counts too. A bare `return` before `}`, or
on its own line before `if` or `const`, still works. Use `return;` to
make a bare return explicit if the next statement begins with a name or
another [expression starter](../../spec/current/LANGUAGE.md#return-boundaries).

The two diagnostics `SYN11` and `SYN12` are newer than the published
`@tsonic/javascript@0.2.0` compiler.

### Try both rules

Build the [sibling checkouts](../examples/README.md#3-emit-a-library).
From the frontend checkout, compile the [two functions](../examples/syntax.ts)
into a fresh directory and run the [Node caller](../examples/syntax.mjs).

```sh
node ../tsonic-javascript/dist/driver.js --out .temp/syntax \
  --library docs/examples/syntax.ts --export heading --export within
node docs/examples/syntax.mjs .temp/syntax
```

The caller prints the path and emoji on separate lines. It checks that
`within(0)` and `within(9)` succeed and that `within(-1)` and `within(10)`
fail.

For exceptional control flow, scoped cleanup and suspension see [Resources](resources.md). The [syntax inventory](../../spec/current/LANGUAGE.md#syntax-boundary) defines the supported forms. It excludes arbitrary JavaScript objects, prototype mutation, `any`, class inheritance, optional/rest arguments and ambient external declarations.

[← First program](../examples/README.md) · [Next · Calls, types and specialization →](types.md)
