# What a writer reads

These are output sketches. The [full examples](body-examples.md) give the assumptions and checks. Names stand for selected functions. Each column below shows a function body or a fragment inside the surrounding failure boundary.

## When a writer needs a missing answer

A writer may choose an idiomatic representation and format the result. If it must derive a fact about the program, stop that part before writing the derivation. Send the two shared maintainers one letter with the source example, the missing answer and the exact place that needs it. Continue independent work meanwhile.

The shared pair resolves the question in the [shared contract](bodies.md), updates the shared LLD first, then implements and tests the answer. Supply it to all four writers. A writer that derives the fact has a defect even when its output happens to be correct. The [decision table](body-answers.md) records the current boundary.

## Sum the positive elements

```ts
export function sum(xs: int32[]): int32 {
    let total = 0;
    for (const x of xs) {
        if (x > 0) total += x;
    }
    return total;
}
```

`selection.body` gives a synchronous function taking a read of the array. Its root `statement` declares `total`, traverses `xs` once and returns `total`. The item and accumulator `binding` reads give a read loan and a mutable local. Both uses of the item copy the integer. Its source stays unchanged and its loan needs neither an address nor escape, so the target may hold it by value. The body tests `x > 0` and updates only on true. The `expression` reads and update specify signed 32-bit wrapping. No index is observed. Exhaustion reaches the return. `cleanup` has no work.

| JavaScript | C# | Rust | Mojo |
| --- | --- | --- | --- |
| `let total = 0;` | `int total = 0;` | `let mut total = 0i32;` | `var total = Int32(0)` |
| `for (const x of xs) {` | `foreach (int x in xs) {` | `for &x in xs {` | `for x in xs:` |
| &emsp;`if (x > 0)` | &emsp;`if (x > 0)` | &emsp;`if x > 0 {` | &emsp;`if x > 0:` |
| &emsp;&emsp;`total = (total + x) \| 0;` | &emsp;&emsp;`total = unchecked(total + x);` | &emsp;&emsp;`total = total.wrapping_add(x);` | &emsp;&emsp;`total += x` |
| `}` | `}` | &emsp;`}`<br>`}` | |
| `return total;` | `return total;` | `total` | `return total` |

## Hand off two arguments

```ts
save(load(a), parse(b));
```

The call `expression` has two ordered arguments and one handoff. The first use owns a value with a fallible end. Its `binding` stays live through the second argument. The second produces an integer. Only its failure enters the caller's `cleanup` for the first value. A failed end replaces that error. On handoff `save` takes ownership even if it fails. The fragments end at the final call of a function returning no value.

| JavaScript | C# | Rust | Mojo |
| --- | --- | --- | --- |
| `const x = load(a);` | `var x = Load(a);` | `let x = load(a)?;` | `var x = load(a)` |
| `let y;` | `int y;` | `let y = match parse(b) {` | `var y: Int32` |
| `try { y = parse(b); }` | `try { y = Parse(b); }` | &emsp;`Ok(v) => v,` | `try:`<br>&emsp;`y = parse(b)` |
| `catch (e) {` | `catch (Fault) {` | &emsp;`Err(e) => {` | `except e:` |
| &emsp;`end(x);` | &emsp;`End(x);` | &emsp;&emsp;`try_release(x)?;` | &emsp;`x^.release()` |
| &emsp;`throw e;` | &emsp;`throw;` | &emsp;&emsp;`return Err(e);` | &emsp;`raise e^` |
| `}` | `}` | &emsp;`}`<br>`};` | |
| `save(x, y);` | `Save(x, y);` | `save(x, y)` | `save(x^, y)` |
