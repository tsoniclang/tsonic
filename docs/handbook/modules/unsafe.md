---
title: "Checking a condition before an unsafe call"
description: "Guard the operation that has an extra requirement. Keep the responsibility inside one function that knows how to meet it."
spec: ["BOUNDARIES.md", "RESOURCES.md"]
---

## Find the value a function cannot accept

A signed 32-bit integer ranges from −2147483648 through 2147483647. A function returning the absolute value as an `int32` can handle every input except the smallest one. Its positive counterpart would be 2147483648.

Here the [rules for the input](external.md) give this requirement a name, `"minimum"`. Even a direct call with a small number needs an acknowledgement.

```ts {file="length.ts" project="direct" refused="UNSAFE01"}
import { attr, native } from "lang:attributes";
attr(native({ thread: "any", requires: "nothing" }), {
    n: native({ requires: "minimum" })
});
declare function magnitude(n: int32): int32;

export function length(): int32 {
    return magnitude(-4);
}
```

```errors
length.ts:8
return magnitude(-4);
       ^ UNSAFE01 Acknowledge this unsafe operation at the call site. This has to hold: n: not the smallest number of its type
```

An ordinary native declaration or platform description can omit the caller requirements. Calling that function directly also needs an acknowledgement. Check the native contract first. The missing information cannot justify declaring the function safe for every input. An acknowledgement cannot supply a missing thread or make an unsupported operation available.

## Check the input and acknowledge one call

Return `null` for the one number the implementation cannot handle. After the check, write `unsafe` around a short [arrow](../functions/arrows.md) that calls the external operation. The caller of `length` now needs no special knowledge about `magnitude`.

```ts {file="length.ts" project="checked" call="[length(-4), length(-2147483648)]" gives="[4, null]"}
import { unsafe } from "lang:unsafe";
import { magnitude } from "./magnitude.ts";

export function length(n: int32): int32 | null {
    if (n === -2147483648) { return null; }
    return unsafe(() => magnitude(n));
}
```

Each target has a [declaration](external.md) with the same requirement and its own implementation.

### JavaScript

```ts {file="magnitude.js.ts" project="checked" target="js"}
import { magnitude as host } from "./native/magnitude.js";
import { attr, native } from "lang:attributes";
attr(native({ binds: host, thread: "any", requires: "nothing" }), {
    n: native({ requires: "minimum" })
});
export declare function magnitude(n: int32): int32;
```

```js {file="src/native/magnitude.js" project="checked" target="js"}
export function magnitude(n) { return Math.abs(n); }
```

### Mojo

```ts {file="magnitude.mojo.ts" project="checked" target="mojo"}
import { magnitude as host } from "./magnitude.mojo";
import { attr, native } from "lang:attributes";
attr(native({ binds: host, thread: "any", requires: "nothing" }), {
    n: native({ requires: "minimum" })
});
export declare function magnitude(n: int32): int32;
```

```mojo {file="src/__init__.mojo" project="checked" target="mojo"}
# Native files of the application.
```

```mojo {file="src/magnitude.mojo" project="checked" target="mojo"}
def magnitude(n: Int32) -> Int32:
    return abs(n)
```

### C#

```ts {file="magnitude.csharp.ts" project="checked" target="csharp"}
import { Magnitude } from "./magnitude.cs";
import { attr, native } from "lang:attributes";
attr(native({ binds: Magnitude.of, thread: "any", requires: "nothing" }), {
    n: native({ requires: "minimum" })
});
export declare function magnitude(n: int32): int32;
```

```csharp {file="src/magnitude.cs" project="checked" target="csharp"}
public static class Magnitude
{
    public static int of(int n) => Math.Abs(n);
}
```

### Rust

```ts {file="magnitude.rust.ts" project="checked" target="rust"}
import { magnitude as host } from "./magnitude.rs";
import { attr, native } from "lang:attributes";
attr(native({ binds: host, thread: "any", requires: "nothing" }), {
    n: native({ requires: "minimum" })
});
export declare function magnitude(n: int32): int32;
```

```rust {file="src/magnitude.rs" project="checked" target="rust"}
pub fn magnitude(n: i32) -> i32 { n.abs() }
```

## Keep the acknowledgement to one call

The `if` statement performs the check. `unsafe` acknowledges the condition and generates no run-time guard. Its argument must be a literal synchronous arrow with no parameters and one call as its expression. A function variable, a block of statements or an async arrow cannot replace it.

## Keep a known contradiction out

The compiler rejects a call when it can see the forbidden value even inside `unsafe`.

```ts {file="length.ts" project="bad" refused="UNSAFE03"}
import { unsafe } from "lang:unsafe";
import { attr, native } from "lang:attributes";
attr(native({ thread: "any", requires: "nothing" }), {
    n: native({ requires: "minimum" })
});
declare function magnitude(n: int32): int32;

export function length(): int32 {
    return unsafe(() => magnitude(-2147483648));
}
```

```errors
length.ts:9
return unsafe(() => magnitude(-2147483648));
                              ^ UNSAFE03 A known argument violates the unsafe operation's precondition.
```

Keep the guard even when examples with small inputs work. Acknowledgement applies only to the selected operation. The program still checks its arguments, types, [borrows](../ownership/ownership.md), transfers and possible failures in the usual way. It cannot run foreign code [at compile time](../compile-time/comptime.md).

## State a condition in words

Some conditions have no built-in name. Write the exact requirement in `text`. The wrapper below checks both ends of a range before handing the values to a native operation. A caller that supplies the wrong order gets a useful error.

```ts {file="clip.js.ts" project="range" target="js"}
import { clip as host } from "./native/clip.js";
import { attr, native } from "lang:attributes";
attr(native({
    binds: host, thread: "any",
    requires: { text: "The low limit is at most the high limit." }
}));
export declare function clip(
    value: int32, low: int32, high: int32
): int32;
```

```js {file="src/native/clip.js" project="range" target="js"}
export function clip(value, low, high) {
    return Math.min(high, Math.max(low, value));
}
```

```ts {file="clip.mojo.ts" project="range" target="mojo"}
import { clip as host } from "./clip.mojo";
import { attr, native } from "lang:attributes";
attr(native({
    binds: host, thread: "any",
    requires: { text: "The low limit is at most the high limit." }
}));
export declare function clip(
    value: int32, low: int32, high: int32
): int32;
```

```mojo {file="src/__init__.mojo" project="range" target="mojo"}
# Native files of the application.
```

```mojo {file="src/clip.mojo" project="range" target="mojo"}
def clip(value: Int32, low: Int32, high: Int32) -> Int32:
    return min(high, max(low, value))
```

```ts {file="clip.csharp.ts" project="range" target="csharp"}
import { Limits } from "./clip.cs";
import { attr, native } from "lang:attributes";
attr(native({
    binds: Limits.clip, thread: "any",
    requires: { text: "The low limit is at most the high limit." }
}));
export declare function clip(
    value: int32, low: int32, high: int32
): int32;
```

```csharp {file="src/clip.cs" project="range" target="csharp"}
public static class Limits
{
    public static int clip(int value, int low, int high) =>
        Math.Clamp(value, low, high);
}
```

```ts {file="clip.rust.ts" project="range" target="rust"}
import { clip as host } from "./clip.rs";
import { attr, native } from "lang:attributes";
attr(native({
    binds: host, thread: "any",
    requires: { text: "The low limit is at most the high limit." }
}));
export declare function clip(
    value: int32, low: int32, high: int32
): int32;
```

```rust {file="src/clip.rs" project="range" target="rust"}
pub fn clip(value: i32, low: i32, high: i32) -> i32 {
    value.clamp(low, high)
}
```

The wrapper is the same on every target.

```ts {file="bounded.ts" project="range" call="[bounded(18, 0, 10), bounded(8, 9, 1)]" gives='["10", "Reversed limits"]'}
import { unsafe } from "lang:unsafe";
import { clip } from "./clip.ts";

function checkedClip(value: int32, low: int32, high: int32): int32 {
    if (low > high) {
        throw new Error("Reversed limits");
    }
    return unsafe(() => clip(value, low, high));
}

export function bounded(value: int32, low: int32, high: int32): string {
    try {
        return `${checkedClip(value, low, high)}`;
    } catch (error) {
        return error.message;
    }
}
```

The compiler cannot prove the English sentence. Anyone changing the implementation must keep the check and its contract in agreement. If the wrapper cannot establish the condition, its caller still needs to know about it.

## Require a condition on a function with a body

Place the condition before the function in `queue.ts`. A method receives its condition through the member map on the class.

```ts sketch
import { attr, native } from "lang:attributes";

attr(native({ requires: { text: "The queue is open." } }));
export function enqueue(): void {}

attr({ put: native({ requires: { text: "The queue is open." } }) });
export class Queue { put(): void {} }
```

The only rule allowed on a body is a text condition. The same rule works
for a method, a static method or a constructor. Check the condition before
the call and acknowledge the call with `unsafe`. The compiler still checks
the body. Calls inside it and calls that compute arguments need their own
acknowledgements when they have conditions.

If `Queue` is an interface, calling `put` through the interface or a type
parameter bounded by it requires the acknowledgement. A concrete method
without a condition can be called directly without it. A method with a
condition cannot implement an interface method that has none. A function
value cannot drop a condition, and an automatic hook has no call site
where the caller could acknowledge one.

## Tell your unsafe code from the compiler's

Two things are called unsafe. They have different owners.

| Where it is | Who is responsible |
| --- | --- |
| `unsafe(() => …)` in Tsonic source, an unsafe block in a native file, a raw pointer | The person who writes it |
| The code that a Tsonic compiler generates for ordinary source, and the runtime and libraries it uses | The Tsonic project |

`unsafe` in Tsonic says that you have met one condition which the compiler
cannot verify. Types and ownership are still checked inside the arrow. The
bounds check is left out in one form only, [`unsafe(() => items[i])`](../collections/unchecked.md),
because there the condition is that the index is in range. An access or a
call with a wrong condition can read or write memory that is no longer valid.

| Target | Generated code for ordinary source |
| --- | --- |
| JavaScript | Has no raw memory access. Raw pointers are unavailable. |
| C# | Is compiled with unsafe blocks turned off. Operations on raw storage are in separate files. |
| Rust | Starts with `#![forbid(unsafe_code)]`. Raw storage and calls you mark as unsafe are in separate modules. |
| Mojo | Can contain pointers whose origin Mojo does not check, such as `ImmUnsafeAnyOrigin`. The Tsonic compiler has checked the lifetime before it writes them. |

To find your own unsafe code, search the source for `unsafe`, the native
files and imports from `@tsonic/pointers`.
