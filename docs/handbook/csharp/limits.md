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

Look in `out/csharp/generated/Exports.cs` for the public signature.
The [caller](embedding.md) obtains the namespace from the declaring
type of `main.weigh`. The first exported alias of a record in the
selected modules gives its CLR name. With `export type Row = …` the
caller uses `Row`. Additional names appear in `types[].aliases` in
the manifest. Without an alias, a record name starts with `Record_`
and a code derived from the structure. The code normally has eight
hex digits and can extend on collision. Unrelated exports leave it
unchanged.

| Tsonic | C# caller |
| --- | --- |
| Numbers, `boolean`, bounded index | Use the corresponding scalar. `int32` and `uint32` become `int` and `uint`. The wrapper checks the index bound. |
| `string`, optional value, `unknown` | Text copies to `string`. Absence uses `null`. An unknown value uses `object`. |
| Arrays, lists and data records | Arrays and generated structs copy their contents. The wrapper checks fixed lengths and writes back changes. |
| A union with distinct CLR arm types | Pass the active value as `object`. The wrapper copies that arm. |
| `Slice<T>` or `mut<Slice<T>>` input | A synchronous call with compatible storage that keeps no loan takes `ReadOnlySpan<T>` or `Span<T>`. Otherwise use an array. The wrapper keeps the copy until completion and writes mutable elements back. |
| A read result | The wrapper copies a scalar, string or supported small data value before releasing its inputs. Return an owned value for a mutable result. |
| `Map<K,V>`, `Set<T>` | Read and owned inputs use `IReadOnlyDictionary<K,V>` and `IReadOnlySet<T>`. Mutable inputs use `ref Dictionary<K,V>` and `ref HashSet<T>`. Results use `Dictionary<K,V>` and `HashSet<T>`. |
| `Sequence<T>`, `AsyncSequence<T>` | Results use `IEnumerable<T>` and `IAsyncEnumerable<T>`. Each step copies an item. A `foreach` or `await foreach` closes the cursor on exit. When driving it by hand, use `Dispose` or `DisposeAsync`. Supply an array for input. |
| `Error` | `System.Exception` carries the message in either direction. A synchronous failure can throw. A task can fail when awaited. |
| `Task<T>` | Await the returned `Task<T>`. A call that borrows inputs can keep them through completion. Await a task before passing its value as input. |
| A callback or a single-method interface | Use a delegate for an immediate callback or a consuming method. Return data in place of a callable result. |

Maps and sets copy entries in enumeration order. CLR collections give
no ordering guarantee here. Export an array when the order matters.

### Choose a public class form

| Class | What the caller gets |
| --- | --- |
| Public data only | A copied struct. A mutable parameter writes changes back through `ref`. |
| Private state, a drop hook or an owned value with either | A sealed disposable handle. Private fields are never public. |
| `@reference` | A handle that preserves object identity across transfers. |
| Explicit `@finish` obligation | No CLR representation. Finish the resource inside a Tsonic wrapper. |

### Transfer a handle

A class marked `@reference` can cross the boundary as a direct input
or as a top-level owned result. Get its sealed handle from an exported
function and call other exported functions to use it. Keep reference
fields inside Tsonic.

A borrow lasts through the call, including any pending work. An owned
input transfers the object. Access through the old handle then throws
`ObjectDisposedException`. Returning that same owner can make the same
handle usable again. Dispose a live owner with `using` or `Dispose()`.
Repeated disposal releases it only once. No finalizer runs user cleanup.

### Dispose a value with a drop hook

A class with a `@drop` method crosses as a handle that you dispose.
This applies to a direct parameter or result with no loans or explicit
finish obligation. Use the sealed handle with
`using`. A forgotten handle never runs its drop hook. For example, if
`Api.make` returns a resource and `Api.read` borrows it, write

```csharp
using var resource = Api.make(5);
int value = Api.read(resource);
```

Passing the handle to an owned input empties it. If the function fails,
the function releases the resource.
A returned value has a fresh handle. Further access through the old one
throws `ObjectDisposedException`. A read can coexist with another read.
Mutation, transfer and disposal require exclusive access.

### Change an unsupported signature

Keep nested owners out of records, lists and unions at this boundary.
Pass each owner directly or return a snapshot. Finish an `@finish`
resource inside a Tsonic wrapper before returning data. Keep classes
whose representation belongs to a provider in the library too.
For recursive data, return flat records with identifiers for links.

A CLR record cannot retain a Tsonic loan. Pass mutable fields separately.
A scalar read field can be copied out. To supply a view as input, pass
the data and construct the view inside the function. Return an owned
value for other borrowed results, including a list for a slice.

If `CSHARP_EXPORT` identifies a type inside a parameter or result,
change that part of the public signature. Expose operations on an
owning handle for `Rc`, `Arc`, `Weak`, `Atomic` and `Mutex`. For `Position`,
`RegExp` and `Match`, expose offsets, pattern text or matched data.
Represent absence with a nullable value. A bare `null` has no public type.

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
import { attr } from "lang:attributes";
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
