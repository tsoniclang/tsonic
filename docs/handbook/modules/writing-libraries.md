---
title: "Writing a source library"
description: "Put a public module and its helpers in one package. Check the package on its own, then call it from a separate application."
spec: ["lld/13-modules.md", "lld/16-our-libraries.md", "lld/21-command.md"]
---

## Choose an import name

An installed Tsonic library has a `name` in `tsonic.json` and no `main`. Here the name is `fare`. Its public entry is `src/index.ts`. Importing `fare` will find that file.

```json {file="tsonic.json" project="fare"}
{
    "name": "fare",
    "targets": ["js", "mojo"],
    "internal": ["rates"]
}
```

A package name cannot begin like a relative path or use a [name reserved by the language](packages.md). A name ending in a colon supplies a family of modules, as in `node:`.

## Keep calculations inside the library

In `internal` list the paths of private modules relative to the source folder, without `.ts`. Only files of this package can import the `rates` module directly.

```ts {file="rates.ts" project="fare"}
export function offPeak(cents: int32): int32 {
    return cents * 3 / 4;
}
```

The public entry uses a relative import to reach the helper. It exports only the function callers need.

```ts {file="index.ts" project="fare"}
import { offPeak } from "./rates.ts";

export function ticket(cents: int32, peak: boolean): int32 {
    if (cents < 0) throw new Error("Negative fare");
    return peak ? cents : offPeak(cents);
}
```

Another public file has the name `fare/pass`. It can use any of the package's modules, even one that a caller cannot import.

```ts {file="pass.ts" project="fare"}
import { ticket } from "./index.ts";

export function week(cents: int32): int32 {
    return ticket(cents, false) * 10;
}
```

## Package the source

For JavaScript the npm package needs its own name and version. Here they are independent of the import name. Include `src` and `tsonic.json` so that consumers get both parts. This local example stays private.

```json {file="package.json" project="fare" target="js"}
{
    "name": "city-fares",
    "version": "1.0.0",
    "private": true,
    "files": ["src", "tsonic.json"]
}
```

Check all three modules from the library directory.

```sh {project="fare" target="js"}
npx tsonic-js check
```

For Mojo, run these commands.

```sh {project="fare" target="mojo"}
pixi run tsonic-mojo check
```

For Mojo, a conda package installs `src` and `tsonic.json` under `share/tsonic/<package>` in the Pixi environment. The [JSON recipe](https://github.com/tsoniclang/libs/blob/main/json/recipe.yaml) shows this layout.

The package needs no generated output. If a source library supports several targets, all share the same Tsonic files. A library that needs [native files](native-files.md) belongs to a single target.

## Call the package from an application

Save the library in a folder called `city-fares`. Create a [new application](../command-line/new.md) in a separate folder beside it. Run the next command in the application folder that contains its own `package.json`. Without that file npm may choose a package higher in the directory tree.

```sh
npm install ../city-fares
```

For Mojo, make the package available in your local channel. Add its package name to the application's Pixi dependencies and run `pixi install`.

On either target, the application's entry file can import `ticket` with `import { ticket } from "fare";` and `week` with `import { week } from "fare/pass";`. A ticket at the off-peak fare of 400 cents costs 300 cents. A weekly pass costs 3000 cents.

Build the application from its folder with [`tsonic-js build`](../command-line/build.md). The compiler includes the modules that the application uses.
