---
title: "Platform behaviour and refusals"
description: "Handle Rust failures, keep returned loans live and check crate metadata, features and tool versions."
spec: ["lld/14-descriptions.md", "lld/09-concurrency.md", "lld/03-ownership.md"]
---

## Return a value or a failure

| Tsonic | Rust caller |
| --- | --- |
| `int32`, `uint32` | `i32`, `u32` |
| A scalar input read by value | Pass the value. |
| A borrowed aggregate | Follow the generated reference and lifetime parameters. |
| A mutable loan | Provide exclusive access for the loan. |
| A function that can fail | Match `Ok(value)` and `Err(error)`. |
| An async function | Drive the returned future on the Tsonic loop. |

An ordinary failure can reach the caller as a `Result`. The
[postage example](embedding.md#match-the-arguments) checks both arms.
A panic on the release profile with `panic = "abort"` ends the process.
A Tsonic error handler cannot recover from it.

A returned loan keeps a relationship to its input. Keep the source
alive and observe any restriction on mutation. Do not extract an
address to extend a lifetime. A generated signature can use a runtime
wrapper around values that carry loans or require cleanup.

## Use a public type

Find a selected function under the library crate and its generated
types under `library::types`. A Rust keyword can require a raw identifier
such as `r#type`. Use the path in the manifest when names collide.
Rust joins names that differ only in Unicode normalization. If your name
would change, its Rust symbol begins with `ts0_` and spells the characters
as numbers. The manifest gives your spelling beside that symbol.
Keep `tsonic_types` and numbered implementation modules private.

The first exported alias in the selected modules gives a structural
type its name. With `export type Row = …`, use `library::types::Row`.
Another alias for that shape names the same type. An unnamed record
gets `Record_` followed by eight hex digits derived from its structure.
A collision can extend the code. Selecting an unrelated function
leaves the name unchanged.

Use `Row::new` and named getters on an ordinary record. A getter such
as `row.get_grams()` borrows its field. Construct an opaque class with
an exported factory. Sequences have aliases for their runtime types.
For an interface, implement the [public trait](embedding.md#implement-an-interface)
and follow its ownership and release signatures. Keep any `Owned`
or `Borrowed` wrapper shown in the declaration.

## Wait for work

An application starts its own thread loop. For a library, see
[calling from Rust](embedding.md#call-a-library-with-tasks).
An ordinary task call written as a statement gives the task to
the thread as [background work](../concurrency/tasks.md#run-work-in-the-background).
Keep the task and await it to observe the result yourself.

Closing a suspended task follows its current wait and runs cleanup.
A deep chain of tasks closing one another can exhaust the native stack.
Leaving a sequence early closes its producer.

## Use native storage and attributes

Supply each installed [native crate](libraries.md#install-dependencies)
through Cargo. For example, add `node_modules/@tsonic/pointers` by path
to use [raw pointers](pointers.md). A raw pointer carries no Rust
lifetime proving its owner is still live.

The Rust target can express [attributes](../compile-time/attributes.md)
such as `inline` on a function and `align` on a represented type.
A structural record alias has no layout of its own. Use a class when
the type needs its own alignment. The shared `deprecated` marker on
an alias or its field produces a source note. Keep CLR attributes such
as `Description` in [C# source files](../modules/targets.md).

For `cname`, select a synchronous function that cannot fail. Pass
fixed-width integers, `boolean`, `float32` or `float64` by value.
Return one of those types or `void`. A `string` input or result needs
a [native Rust wrapper](native-files.md) that defines the encoding,
buffer length, lifetime and ownership for C callers.

Choose a C symbol that no native file exports. A private Rust function
can reserve a symbol with `#[unsafe(export_name = "name")]`. If
`RUST_ATTRIBUTE` names an existing symbol, change one export and
update the callers that use it.

Rust rejects [GPU imports](../gpu/first.md) at compile time. Importing
`gpu:core` without a provider gives `RUST_LINK`. Keep GPU imports in
a [Mojo-specific file](../modules/targets.md) and supply a CPU
implementation in the common file.

## Adapt a native signature

For a [Rust import](libraries.md), the reader names tuple fields
`first` through `twelfth`. Larger tuples need a named struct. A
`LINK10` diagnostic at an import can also mean that a Rust type
has no direct Tsonic equivalent. Use a [Rust wrapper](native-files.md)
to preserve the information the caller needs.

| Rust type | What the wrapper can expose |
| --- | --- |
| `Option<Option<T>>` | Distinguish `None`, `Some(None)` and `Some(Some(value))` inside the wrapper. Return a tag and the value when present. |
| `Vec<()>` | Return the length. The elements carry no data. |
| `Result<Result<T, E>, F>` | Combine the errors into one error type and return one `Result`. |

A native generic type can also cause `RUST_LINK` if a type argument
needs Tsonic cleanup. Even a marker parameter can cause this error.
Expose a wrapper without that parameter and keep cleanup with the
Tsonic owner.

## Read a refusal

| Code | What to check |
| --- | --- |
| `RUST_VERSION` | Check the compiler, edition, runtime and the documentation format that the reader supports. |
| `RUST_EXPORT` | Select at least one concrete function without repeating a public name in a module. |
| `RUST_LINK` | Check the provider path, locked dependencies, enabled features, trait bounds and native signature. |
| `RUST_ATTRIBUTE` | Check the marker, declaration and location named by the diagnostic. |
| `RUST_INTERNAL` | Report a compiler failure with the source, command, version and any reported offset. |
| `LINK10` | Expose a smaller interface for an imported declaration with no Tsonic form. |

A native diagnostic from Cargo can also point at a source file in an
installed crate. Resolve it in the crate that owns the implementation.
Do not edit the generated Tsonic output to make it compile.
