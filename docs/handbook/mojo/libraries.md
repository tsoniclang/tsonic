---
title: "Libraries and native files"
description: "Install library sources, match a declaration to a Mojo function and diagnose a failed link."
spec: ["BOUNDARIES.md", "LANGUAGE.md", "RESOURCES.md"]
---

## Choose a package

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

Use the [Pixi environment](build.md) for Mojo and its platform dependencies. Install Tsonic libraries with npm. For example, run `npm install @tsonic/node-native @tsonic/globals-native`.

| Import | npm package |
| --- | --- |
| `node:path`, `node:fs` and other [Node modules](../libraries/modules.md) | `@tsonic/node-native` |
| `js:console`, `js:url` and other [JavaScript modules](../libraries/modules.md#choose-a-javascript-module) | `@tsonic/globals-native` |
| `@tsonic/json` | `@tsonic/json` |

For a direct import of a Mojo module, use the module's dotted name. The reader uses `mojo doc` to obtain its declarations. Where a signature cannot be expressed directly, declare a smaller operation and implement it in a native file.

## Supply the implementation

Import the file in a declaration module for Mojo, as in the [label example](../modules/external.md). Include `__init__.mojo` in the package directory and its subdirectories that contain native files. Use either `label.mojo` or `label/__init__.mojo` for a module. Use the latter if it has native submodules. The import names the file itself, for example `"./label/__init__.mojo"`.

You can also import a function directly, without a declaration. The compiler reads its signature. It cannot read promises about threads and safety there, so the call belongs to the program thread and needs [`unsafe`](../modules/unsafe.md).

`binds` selects the function. Its number of arguments, types and conventions must match the declaration. A `mut<T>` input gives the function a `mut` parameter. An implementation marked `raises` needs a declaration that allows failure. Two overloads with the same number of arguments are ambiguous. Give them different names. Check bounds on generic arguments at the call as well.

Implement a declared class as a struct with `__init__` for its constructor. A handle with the `identity` fact needs `Identifiable`. Keep operations that construct a record belonging to the program in a [target file](../modules/targets.md) such as `label.mojo.ts`. A native file can pass a generic argument through without naming that record.
