---
title: "Platform behaviour and refusals"
description: "Check the C# boundary, wait for work and diagnose problems with projects, metadata and native methods."
spec: ["lld/13-modules.md", "lld/09-concurrency.md", "lld/14-descriptions.md"]
---

## Handle asynchronous work

A task has one owner. Keep it and [await it](../concurrency/tasks.md)
to observe its result and handle failure. Calling a task-producing
function as a statement starts background work on the calling thread.
A later failure goes to the thread’s uncaught error handling, outside
a handler around the original call.

The generated application starts its dispatcher. In a .NET caller,
[use the host named by the manifest](embedding.md#call-a-library-with-tasks).
An already complete wait can return immediately. A pending operation
needs the dispatcher to run. Closing a suspended task starts at the
innermost wait and runs the necessary cleanup.

## Check the boundary

| Tsonic | C# caller |
| --- | --- |
| `int32`, `uint32` | `int`, `uint` |
| `string` | `string`. The .NET `Length` counts UTF-16 code units. |
| A supported list or fixed array | Use the array type in the generated signature. |
| A writable parameter | Pass a variable by `ref`. The update must finish before the call returns. |
| `Task<T>` | Await the public `Task<T>` after converting the result type. |
| A failure | A synchronous call can throw. A task can fail when awaited. |

A public method can return borrowed text. The caller receives a
`string` copied before the source is released. A returned record can
also contain a borrowed scalar, which the caller gets by value.
Such a record can only cross this boundary as a result. For other
loans, return an owned value or make a copy where the type permits it.

A callback used only during a call can borrow a delegate. An interface
with a single consuming method can take ownership of the delegate.

An exported `async` function can accept a `ref` parameter if the
compiler can prove that the function completes without suspending.
The caller still receives a task. A CLR `ref` cannot survive across
a wait. If the function can suspend, pass the initial value and
return the update or put the update in a synchronous function.

If two arms of a union have the same CLR type, a caller cannot select
the arm by type. Export a separate function for each arm. When
importing a .NET tuple with eight or more elements, expose a named
record instead.

## Use memory and attributes

Add the [native project reference](libraries.md#install-dependencies)
for each installed library. For example, the pointer library uses
`node_modules/@tsonic/pointers/pointers.csproj`. Follow
[the pointer lifetime rules](pointers.md) even in a test build.

An `inline` request leaves the final choice to the JIT or AOT compiler.
See [attributes](../compile-time/attributes.md) for placement and
deprecation messages.

### Give metadata a distinct owner

For `type Row = { n: int32 }`, the alias `Row` has no CLR type of
its own. The field `n` has no CLR field specific to that alias either.
A .NET attribute such as `Description("row")` on `Row` or
`Description("count")` on `Row.n` would also affect other records
with the same shape.

Use a class when a tool needs to read the metadata. Choose an
attribute that permits the corresponding type or field.

```ts sketch
import { Description } from "System.ComponentModel";

attr(Description("row"), { n: Description("count") });
class Row {
    n: int32;
    constructor(n: int32) { this.n = n; }
}

export function count(n: int32): int32 {
    const row = new Row(n);
    return row.n;
}
```

The shared `deprecated` marker on an alias or its field can still
produce a note in the generated source.

### Export a C symbol

Select a synchronous library function that cannot fail. For `cname`,
use fixed-width integers, `boolean`, `float32` or `float64` as inputs
and a result of one of those types or `void`. The C entry represents
a Boolean as one byte. Publish a Native AOT shared library for the
native symbol. A normal managed call uses the managed method.

A managed `string` has no automatic C representation. This applies
to both inputs and results. For a C API that exchanges text, implement
the boundary in a [native C# file](native-files.md). Specify the
encoding, the length in bytes, the lifetime of the buffer and who
releases it. Keep the conversion inside that boundary.

## GPU imports

C# rejects [GPU imports](../gpu/first.md) at compile time. Importing
`gpu:core` without a provider gives `LINK07`. Keep GPU imports in
a [Mojo-specific file](../modules/targets.md) and supply a CPU
implementation in the common file.

## Read a refusal

| Code | What to check |
| --- | --- |
| `CSHARP_PROJECT` | Keep one SDK project in the package root. Check the properties, provider references and restore output. For a missing or invalid pattern reader, reinstall the matching compiler. |
| `CSHARP_VERSION` | Check the selected .NET 11 SDK, reference pack and target framework. |
| `CSHARP_METADATA` | Check the assembly named in the message and its references. Restore or rebuild the missing input. |
| `CSHARP_LINK` | Supply one native implementation matching the declaration, including conversions and callback types. |
| `CSHARP_ATTRIBUTE` | Check the [C entry](#export-a-c-symbol) and its scalar signature, or the [owner of the metadata](#give-metadata-a-distinct-owner) and the allowed attribute targets. |
| `CSHARP_INTERNAL` | The backend API uses this code for a compiler failure. Report the command, version, source and any offset the command prints. |
| `CSHARP_EXPORT` | Check that the public inputs and result can cross the [managed boundary](#check-the-boundary). |
| `LINK10` | A declaration in an imported library has no Tsonic form. Expose a smaller operation. |
| `EXTERNAL02` | Match the external rules to the declaration. |

A platform compiler may also report a problem in a native file when
the SDK compiles the application. See [the shared diagnostics](../reference/errors.md)
for errors that apply before target selection.
