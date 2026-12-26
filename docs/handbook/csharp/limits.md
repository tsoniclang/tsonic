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
| A writable parameter | Pass a variable by `ref` to a synchronous method. |
| `Task<T>` | Await the public `Task<T>` after converting the result type. |
| A failure | A synchronous call can throw. A task can fail when awaited. |

A public method needs an owned result. Return a value or copy the
contents if the program otherwise returns a loan into another object.
Keep any copy within the type’s copying rules. Do not hold a CLR `ref`
across an asynchronous call.

## Use memory and attributes

Add the [native project reference](libraries.md#install-dependencies)
for each installed library. For example, the pointer library uses
`node_modules/@tsonic/pointers/pointers.csproj`. Follow
[the pointer lifetime rules](pointers.md) even in a test build.

An `inline` request leaves the final choice to the JIT or AOT compiler.
A managed library can expose a separate C entry point with `cname`.
Select a synchronous function that cannot fail, with scalar inputs
and a scalar or void result. Publish a Native AOT shared library for
the native symbol. A normal managed call uses the managed method.
See [attributes](../compile-time/attributes.md) for placement and
deprecation messages.

C# rejects [GPU imports](../gpu/first.md) at compile time. Importing
`gpu:core` without a provider gives `LINK07`. Keep GPU imports in
a [Mojo-specific file](../modules/targets.md) and supply a CPU
implementation in the common file.

## Read a refusal

| Code | What to check |
| --- | --- |
| `CSHARP_PROJECT` | Keep one SDK project in the package root. Check the properties, provider references and restore output. |
| `CSHARP_VERSION` | Check the selected .NET 11 SDK, reference pack and target framework. |
| `CSHARP_METADATA` | Check the assembly named in the message and its references. Restore or rebuild the missing input. |
| `CSHARP_LINK` | Supply one native implementation matching the declaration, including conversions and callback types. |
| `CSHARP_EXPORT` | Select a concrete public function with an owned result and representable inputs. |
| `LINK10` | A declaration in an imported library has no Tsonic form. Expose a smaller operation. |
| `EXTERNAL02` | Match the external rules to the declaration. |

A platform compiler may also report a problem in a native file when
the SDK compiles the application. See [the shared diagnostics](../reference/errors.md)
for errors that apply before target selection.
