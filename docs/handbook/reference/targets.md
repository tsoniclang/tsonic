---
title: "Compilation targets"
description: "Choose the output language for a project. The same checks for types and ownership apply to all four targets."
spec: ["../../compilers/shared/design/HLD.md", "LANGUAGE.md", "../../cli/command/design/21-command.md"]
---

## Choose a target

Choose a backend for each environment where the program will run.
A project can share its source and select more than one backend.

| Target | Key | Default output | Next step |
| --- | --- | --- | --- |
| [JavaScript](../javascript/build.md) | `js` | ES modules in `out/js` | Run with Node |
| [Mojo](../mojo/build.md) | `mojo` | Mojo sources in `out/mojo` | Compile with Mojo |
| [C#](../csharp/build.md) | `csharp` | C# sources in `out/csharp` | Build or publish with the .NET SDK |
| [Rust](../rust/build.md) | `rust` | Rust sources in `out/rust` | Build with Cargo |

[Install the command and backends](../start/install.md) in the project. List the selected keys in `targets` in [the settings file](../modules/settings.md). Each backend uses the common sources, any files for its target and the dependencies for that platform.

## Which features can I use?

| Scope | Examples |
| --- | --- |
| Shared language rules | [Conditions on calls](../modules/unsafe.md), [attribute placement](../compile-time/attributes.md), ownership and the effect of `--test` on [indexed access](../collections/unchecked.md) |
| All four targets | [Unfilled storage](../collections/unfilled.md) and [CPU vectors](../collections/simd.md). The JavaScript implementation works one element at a time. |
| Mojo, C# and Rust | Raw addresses and allocators in `@tsonic/pointers`. See the setup for [Mojo](../mojo/pointers.md), [C#](../csharp/pointers.md) and [Rust](../rust/pointers.md). |
| Mojo | [GPU execution](../gpu/first.md) on compatible Linux hardware. JavaScript checks the kernels and reports no devices. C# and Rust reject GPU imports at compile time. |

An attribute may request a native facility. Check that the selected
target can supply it even when its placement is valid.

## Integer overflow

An ordinary `+`, `-`, `*`, `**` or negation becomes the ordinary operation of the target. If the result does not fit its type, the target and its build decide what happens.

| Target | An ordinary addition | When the result does not fit |
| --- | --- | --- |
| JavaScript | `a + b \| 0` for `int32` | The low bits remain. |
| Mojo | `a + b` | The low bits remain. |
| C# | `a + b` | The low bits remain, unless the project sets `CheckForOverflowUnderflow`. Then the operation throws. |
| Rust | `a + b` | A debug build stops the program with a panic. A release build keeps the low bits, unless the Cargo profile sets `overflow-checks`. |

Do not write a program that depends on one row. Use [`common:wrapping`](../basics/arithmetic.md#recognise-overflow) to keep the low bits and [`common:checked`](../basics/arithmetic.md#stop-on-overflow) to report an error. Both mean the same on every target.

## Tasks and async sequences

A [background call](../concurrency/tasks.md#run-work-in-the-background) leaves its result to the runtime. Wait explicitly to use the result or handle a failure. Avoid relying on the delay before a completed task resumes. Task ownership, closing an iterator and the reporting of an unhandled failure can depend on the platform.

| Target | What to check before returning or dropping a task |
| --- | --- |
| [JavaScript](../javascript/limits.md#work-with-promises-and-async-generators) | An ordinary exit that discards an owned task can be refused. Use an explicit wait to observe the result. |
| [Mojo](../mojo/limits.md#wait-for-work-and-handle-errors) | Releasing the owner can close a suspended task immediately. Cleanup can fail at that point. |
| [C#](../csharp/limits.md#handle-asynchronous-work) | Keep the dispatcher running for pending operations. A managed caller uses the host named by the manifest. |
| [Rust](../rust/limits.md#wait-for-work) | Drive a library future on the Tsonic loop. Closing a chain of waits can use the native stack. |

## Keep the same public interface

Import the common file name. A [file for one target](../modules/targets.md) can replace the implementation while keeping the names and types of public declarations. Use the common name in the package settings too. Here each implementation returns the same abbreviation.

```ts {file="unit.ts" project="scale"}
export function unit(): string { return "metres"; }
```

```ts {file="unit.js.ts" target="js" project="scale"}
export function unit(): string { return "m"; }
```

```ts {file="unit.mojo.ts" target="mojo" project="scale"}
export function unit(): string { return "m"; }
```

```ts {file="unit.csharp.ts" target="csharp" project="scale"}
export function unit(): string { return "m"; }
```

```ts {file="unit.rust.ts" target="rust" project="scale"}
export function unit(): string { return "m"; }
```

For C# put the same implementation returning `"m"` in `unit.csharp.ts`.
For Rust put it in `unit.rust.ts`. The importer below always names
`unit.ts`.

```ts {file="label.ts" project="scale" call="label(3)" gives='"3 m"'}
import { unit } from "./unit.ts";

export function label(length: int32): string {
    return `${length} ${unit()}`;
}
```

The program uses the same rules for [division and rounding](../basics/arithmetic.md), [cleanup](../errors/cleanup.md) and [map order](../collections/maps.md) across targets. Calls into a native library and the scheduling of [tasks](../concurrency/tasks.md) use the platform. A program should not depend on a particular delay when a completed task is awaited.
