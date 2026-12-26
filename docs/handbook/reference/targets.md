---
title: "Compilation targets"
description: "Choose the output language for a project. The same checks for types and ownership apply to all four targets."
spec: ["HLD.md", "lld/13-modules.md", "lld/21-command.md"]
---

## Choose a target

JavaScript and Mojo are the two targets in the 0.3.0 npm release. C# and Rust are under development. Install the backends you select for each command.

| Target | Key | Default output | Next step |
| --- | --- | --- | --- |
| [JavaScript](../javascript/build.md) | `js` | ES modules in `out/js` | Run with Node |
| [Mojo](../mojo/build.md) | `mojo` | Mojo sources in `out/mojo` | Compile with Mojo |
| [C#](../csharp/build.md) | `csharp` | C# sources in `out/csharp` | Publish with the .NET SDK |
| [Rust](../rust/build.md) | `rust` | Rust sources in `out/rust` | Build with Cargo |

[Install the command and backends](../start/install.md) in the project. List the selected keys in `targets` in [the settings file](../modules/settings.md). Each backend uses the common sources, any files for its target and the dependencies for that platform.

## Which features can I use?

| Scope | Examples |
| --- | --- |
| Shared language rules | [Conditions on calls](../modules/unsafe.md), [attribute placement](../compile-time/attributes.md), ownership and the effect of `--test` on [indexed access](../collections/unchecked.md) |
| Both JavaScript and Mojo | [Unfilled storage](../collections/unfilled.md) and [CPU vectors](../collections/simd.md). Node uses scalar operations for vectors. |
| Mojo only | Raw addresses and custom allocators in `@tsonic/pointers`. [GPU execution](../gpu/layer.md) also requires compatible Linux hardware. |
| Under development | The C# and Rust backends and their planned WGSL translation. Their design tables describe requirements for those backends. |

An attribute may request a native facility. Check that the selected
target can supply it even when its placement is valid.

## Tasks and async sequences

A [background call](../concurrency/tasks.md#run-work-in-the-background) leaves its result to the runtime. Wait explicitly to use the result or handle a failure. Avoid relying on the delay before a completed task resumes. Task ownership, closing an iterator and the reporting of an unhandled failure can depend on the platform.

Read the rules for [JavaScript](../javascript/limits.md#work-with-promises-and-async-generators), [Mojo](../mojo/limits.md#wait-for-work-and-handle-errors), [C#](../csharp/limits.md#handle-asynchronous-work) and [Rust](../rust/limits.md#return-a-value-or-a-failure).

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

```ts {file="label.ts" project="scale" call="label(3)" gives='"3 m"'}
import { unit } from "./unit.ts";

export function label(length: int32): string {
    return `${length} ${unit()}`;
}
```

The program uses the same rules for [integer arithmetic](../basics/arithmetic.md), [cleanup](../errors/cleanup.md) and [map order](../collections/maps.md) across targets. Calls into a native library and the scheduling of [tasks](../concurrency/tasks.md) use the platform. A program should not depend on a particular delay when a completed task is awaited.
