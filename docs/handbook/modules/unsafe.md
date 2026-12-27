---
title: "Checking a condition before an unsafe call"
description: "Guard the operation that has an extra requirement. Keep the responsibility inside one function that knows how to meet it."
spec: ["BOUNDARIES.md", "lld/14-descriptions.md", "lld/09-concurrency.md"]
---

## Find the value a function cannot accept

A signed 32-bit integer ranges from −2147483648 through 2147483647. A function returning the absolute value as an `int32` can handle every input except the smallest one. Its positive counterpart would be 2147483648.

Here the [rules for the input](external.md) give this requirement a name, `"minimum"`. Even a direct call with a small number needs an acknowledgement.

```json {file="src/length.rules.json" project="direct"}
{
    "magnitude": {
        "thread": "any", "requires": "nothing",
        "inputs": [{ "requires": "minimum" }]
    }
}
```

```ts {file="length.ts" project="direct" refused="UNSAFE01"}
declare function magnitude(n: int32): int32;

export function length(): int32 {
    return magnitude(-4);
}
```

```errors
length.ts:4
return magnitude(-4);
       ^ UNSAFE01 Acknowledge this unsafe operation at the call site. This has to hold: n: not the smallest number of its type
```

## Check the input and acknowledge one call

Return `null` for the one number the implementation cannot handle. After the check, write `unsafe` around a short [arrow](../functions/arrows.md) that calls the external operation. The caller of `length` now needs no special knowledge about `magnitude`.

```ts {file="length.ts" project="checked" call="[length(-4), length(-2147483648)]" gives="[4, null]"}
declare function magnitude(n: int32): int32;

export function length(n: int32): int32 | null {
    if (n === -2147483648) { return null; }
    return unsafe(() => magnitude(n));
}
```

```json {file="src/length.rules.json" project="checked"}
{
    "magnitude": {
        "thread": "any", "requires": "nothing",
        "inputs": [{ "requires": "minimum" }]
    }
}
```

```js {file="src/length.mjs" project="checked" target="js"}
export function magnitude(n) { return Math.abs(n); }
```

For Mojo, put these two files in `src`. The first marks the folder as a Mojo package.

```mojo {file="src/__init__.mojo" project="checked" target="mojo"}
# Native files of the application.
```

```mojo {file="src/length.mojo" project="checked" target="mojo"}
def magnitude(n: Int32) -> Int32:
    return abs(n)
```

Use the same precondition with the [C#](../csharp/native-files.md)
and [Rust](../rust/native-files.md) implementations.

C# file `src/length.cs`

```csharp {file="src/length.cs" project="checked" target="csharp"}
public static class length
{
    public static int magnitude(int n) => Math.Abs(n);
}
```

Rust file `src/length.rs`

```rust {file="src/length.rs" project="checked" target="rust"}
pub fn magnitude(n: i32) -> i32 { n.abs() }
```

The `if` statement performs the check. `unsafe` acknowledges the condition and generates no run-time guard. Its argument must be a literal synchronous arrow with no parameters and one call as its expression. A function variable, a block of statements or an async arrow cannot replace it.

## Keep a known contradiction out

The compiler rejects a call when it can see the forbidden value even inside `unsafe`.

```json {file="src/length.rules.json" project="bad"}
{
    "magnitude": {
        "thread": "any", "requires": "nothing",
        "inputs": [{ "requires": "minimum" }]
    }
}
```

```ts {file="length.ts" project="bad" refused="UNSAFE03"}
declare function magnitude(n: int32): int32;

export function length(): int32 {
    return unsafe(() => magnitude(-2147483648));
}
```

```errors
length.ts:4
return unsafe(() => magnitude(-2147483648));
                              ^ UNSAFE03 A known argument violates the unsafe operation's precondition.
```

Keep the guard even when examples with small inputs work. Acknowledgement applies only to the selected operation. The program still checks its arguments, types, [borrows](../ownership/ownership.md), transfers and possible failures in the usual way. It cannot run foreign code [at compile time](../compile-time/comptime.md).

## State a condition in words

Some conditions have no built-in name. Write the exact requirement in `text`. The wrapper below checks both ends of a range before handing the values to a native operation. A caller that supplies the wrong order gets a useful error.

```json {file="src/clip.rules.json" project="range"}
{
    "clip": {
        "thread": "any",
        "requires": {
            "text": "The lower bound must not exceed the upper bound."
        }
    }
}
```

```js {file="src/clip.mjs" project="range" target="js"}
export function clip(value, low, high) {
    return Math.min(high, Math.max(low, value));
}
```

For Mojo, put these two files in `src`. The first marks the folder as a Mojo package.

```mojo {file="src/__init__.mojo" project="range" target="mojo"}
# Native files of the application.
```

```mojo {file="src/clip.mojo" project="range" target="mojo"}
def clip(value: Int32, low: Int32, high: Int32) -> Int32:
    return min(high, max(low, value))
```

On C# put the native file, `clip.ts` and its rules under `src/chapter/`.
The class is then `chapter_clip` and its method can be called `clip`.
On Rust keep the files in `src`.

C# file `src/chapter/clip.cs`

```csharp {file="src/chapter/clip.cs" project="range" target="csharp"}
public static class chapter_clip
{
    public static int clip(int value, int low, int high) =>
        Math.Clamp(value, low, high);
}
```

Rust file `src/clip.rs`

```rust {file="src/clip.rs" project="range" target="rust"}
pub fn clip(value: i32, low: i32, high: i32) -> i32 {
    value.clamp(low, high)
}
```

```ts {file="clip.ts" project="range" call="[bounded(18, 0, 10), bounded(8, 9, 1)]" gives='["10", "Reversed limits"]'}
declare function clip(value: int32, low: int32, high: int32): int32;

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

A function with a Tsonic body can put a condition in the rules file
beside its source. For example, if the function is in `queue.ts`,
write this in `queue.rules.json`.

```json
{
    "enqueue": { "requires": { "text": "The queue is open." } },
    "Queue.put": { "requires": { "text": "The queue is open." } }
}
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
