---
title: "Libraries and native files"
description: "Install library sources, match a declaration to a Mojo function and diagnose a failed link."
spec: ["BOUNDARIES.md", "lld/14-descriptions.md", "lld/16-our-libraries.md", "lld/09-concurrency.md"]
---

## Choose a package

The [Pixi environment](build.md) supplies the libraries. Include the channel that provides the Tsonic packages in `pixi.toml`. Add the dependencies your program imports and run `pixi install` after editing the manifest.

| Import | Pixi package |
| --- | --- |
| `node:path`, `node:fs` and other [Node modules](../libraries/modules.md) | `node-mojo` |
| `js:globals` and `js:intl` | `globals-mojo` |
| `@tsonic/json` | `json` |

For a direct import of a Mojo module, use the module's dotted name. The reader uses `mojo doc` to obtain its declarations. Where a signature cannot be expressed directly, declare a smaller operation and implement it in a native file.

## Supply the implementation

For the [label example](../modules/external.md), put `label.mojo` next to `label.ts` and `label.rules.json`. Include `__init__.mojo` in the package directory and its subdirectories that contain native files. Use either `label.mojo` or `label/__init__.mojo` for a module. Use the latter if it has native submodules.

The function must match by name, number of arguments, types and conventions. A `mut<T>` input gives the function a `mut` parameter. An implementation marked `raises` needs a declaration that allows failure. The compiler must be able to pick exactly one matching overload. Check bounds on generic arguments at the call as well.

Implement a declared class as a struct of the same name with `__init__` for its constructor. A handle with the `identity` fact needs `Identifiable`. Keep operations that construct a record belonging to the program in a [target file](../modules/targets.md) such as `label.mojo.ts`. A native file can pass a generic argument through without naming that record.
