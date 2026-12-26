---
title: "Compilation targets"
description: "A target turns a checked Tsonic program into code for a particular platform. This handbook covers JavaScript under Node and Mojo on Linux x86-64."
spec: ["HLD.md", "lld/13-modules.md", "lld/16-our-libraries.md", "lld/24-native-targets.md"]
---

## Choose a target

| Target | What it builds | Where to start |
| --- | --- | --- |
| JavaScript | ES modules for Node, with an application entry point or selected library functions | [Install and run](../start/install.md) |
| Mojo | Mojo modules that `mojo build` compiles to a native program | [Install with Pixi](../start/install.md#install-the-mojo-target-with-pixi) |
| .NET | The [design for CIL](https://github.com/tsoniclang/tsonic-cil) describes a separate target. This handbook has no .NET build instructions. | [Target design](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/24-native-targets.md) |

The JavaScript compiler for Tsonic 0.3.0 requires Node 26 starting at 26.13.1. The JavaScript target supports Node. Browsers have not been tested. The Mojo target uses Mojo 1.3.0 on Linux x86-64 with glibc 2.38 or later. Its `node:` and `js:` libraries cover part of the JavaScript packages. Check the [module list](../libraries/modules.md) before choosing a platform for a project.

## Tasks and async sequences

A [background call](../concurrency/tasks.md#run-work-in-the-background) runs to completion on both targets. Use an explicit await to handle a failure or depend on the result. Borrow and completion checks apply on both targets.

| Operation | JavaScript | Mojo |
| --- | --- | --- |
| Wait for a completed task | Resume in a later microtask | May continue immediately |
| Leave a known task in a local at block end | Compile error | Close it now |
| Lose the task on an error path | Work may continue. Release its eventual value and ignore late errors. | Close it now and run cleanup |
| Break from an async loop | Wait for iterator return. A pending body throw wins. | Close immediately. A cleanup error can replace a pending error. |
| Return an unstarted async generator | No cleanup in the body. A known ordinary loss of inputs needing cleanup is refused. | Release inputs in reverse order |

A JavaScript promise adopts the outcome of another promise or a value with a callable `then`. A foreign value whose description hides that property follows the same rule. Describe library results accurately.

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

## Pass numbers to JavaScript

Integer types through 32 bits and both floating-point types use a JavaScript `number`. The generated code keeps operations at the requested width. A `float32` rounds at each operation.

```ts {file="reading.ts" call="steps(16777216)" gives="16777216"}
export function steps(reading: float32): float32 {
    return reading + 1;
}
```

Both 64-bit integer types use a JavaScript `bigint`. In the call and result below, `n` belongs to the JavaScript literal. The Tsonic source has no such suffix.

```ts {file="serial.ts" call="next(9007199254740992n)" gives="9007199254740993n"}
export function next(number: uint64): uint64 {
    return number + 1;
}
```

## Pass bytes and writable inputs

JavaScript supplies a `Uint8Array` for a byte array. For a writable number, pass the object and the key of the place to change. The [library manifest](../modules/embedding.md) lists the inputs and results for each selected function.

```ts {file="packet.ts" call="first(new Uint8Array([42, 17]))" gives="42" target="js"}
export function first(bytes: uint8[2]): uint8 {
    return bytes[0];
}
```

```ts {file="packet.ts" call="(() => { const cell = [10]; count(cell, 0); return cell[0]; })()" gives="11" target="js"}
export function count(value: mut<int32>): void {
    value += 1;
}
```

The JavaScript build emits no TypeScript declaration files for the output. Keep the caller's argument types and access to borrowed values consistent with the manifest.

## Read an error from the JavaScript target

A program can pass the language checks and still have an interface that JavaScript cannot use. For example, JavaScript receives both `int32` and `float64` as numbers. A union of the two gives a caller no way to say which variant it supplies.

| Code | What to check |
| --- | --- |
| `JS_ASYNC01` | Await the task, pass it on or start [background work](../concurrency/tasks.md#run-work-in-the-background). |
| `JS_ASYNC02` | Promise resolution would unwrap this value. Put it in a record before returning or yielding it. A separate class method called `then` is safe. |
| `JS_ASYNC03` | Start the async sequence with a loop or pass it on to an owner that will. |
| `JS_ROOT` | Select an application entry or concrete exported functions of a library. |
| `JS_NAME` | Give each selected function a distinct export name. Avoid `then` because a dynamic import uses promises. |
| `JS_ENTRY` | Expose a signature in which JavaScript can distinguish union members. |
| `JS_PROVIDER` | Check the [native file](../modules/native-files.md) and the operations it exports. |
| `JS_LIMIT` | Check the target's reported limit and the nesting of the selected types. |
| `JS_INTERNAL` | Report the compiler failure with the input and the command. |

For errors in the program itself, see [compiler errors](errors.md). For the settings file or the output folder, see [command errors](limits.md#check-the-project-settings).
