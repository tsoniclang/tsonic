---
title: "Building and running a program"
description: "Generate JavaScript modules or a Mojo program, build the executable when needed and keep the output separate from the sources."
spec: ["lld/21-command.md", "lld/13-modules.md"]
---

## Build the program and run it

Check the application and generate its output with `build`. In a [new project](new.md), run the following commands for JavaScript.

```sh {project="empty" target="js"}
npx tsonic-js new
npx tsonic-js build
node out/js/start.mjs
```

For Mojo, run these commands.

```sh {project="empty" target="mojo"}
pixi run tsonic-mojo new
pixi run build
./app
```

The JavaScript compiler reports the destination and the command to run.

```text
Wrote out/js
Start it with: node out/js/start.mjs
```

The [Pixi project](../start/install.md#install-the-mojo-target-with-pixi) defines a task named `build` in `pixi.toml`.

```text
[tasks]
build = "tsonic-mojo build && mojo build -I out/mojo --fp-mode contract=off -D TSONIC_BUILD out/mojo/start.mojo -o app"
```

The first command writes Mojo sources to `out/mojo`. If it succeeds, the second command builds the executable `app`. The `-I` option names the import folder, `--fp-mode contract=off` keeps multiplication and addition separate, and `-D TSONIC_BUILD` selects the application build. The input is `start.mojo` and `-o` names the executable.

To see the commands separately, run `pixi run tsonic-mojo build`. Its last line starts with `mojo build`. Run that line with the prefix `pixi run`.

## Change the output location

Set `output` in [`tsonic.json`](../modules/settings.md). Here `build` writes to `artifacts/js` or `artifacts/mojo` and stops after at most ten diagnostics if something is wrong.

```json {file="tsonic.json" project="out"}
{
    "targets": ["js", "mojo"],
    "main": "src/main.ts",
    "output": "artifacts/{target}"
}
```

```ts {file="main.ts" project="out"}
export function main(): void {
    const labels = ["First", "Second"];
    if (labels[0] !== "First") throw new Error("Order changed");
}
```

```sh {project="out" target="js"}
npx tsonic-js build --diagnostics 10
node artifacts/js/start.mjs
```

For Mojo, change both `out/mojo` paths in the task to `artifacts/mojo` or run the two commands separately as shown here.

```sh {project="out" target="mojo"}
pixi run tsonic-mojo build --diagnostics 10
pixi run mojo build -I artifacts/mojo --fp-mode contract=off -D TSONIC_BUILD artifacts/mojo/start.mojo -o app
./app
```

## Build again

A successful build replaces the entire output folder. An earlier build leaves a `.tsonic` marker naming its target and version. The next build recognizes that folder even when the compiler version changes.

```sh {project="twice" target="js"}
npx tsonic-js new
npx tsonic-js build
npx tsonic-js build
node out/js/start.mjs
```

For Mojo, run these commands.

```sh {project="twice" target="mojo"}
pixi run tsonic-mojo new
pixi run build
pixi run build
./app
```

Keep every file you edit outside that folder. A nonempty directory without a valid marker for this target gives `FILE04`. So does a destination containing a build input, or one whose path passes through a symbolic link inside the package.

## Recover after an interrupted build

The compiler prepares the next build beside the destination. With the default settings, that directory is `out/js.new`. When replacing existing output it can temporarily put the previous build in `out/js.old`.

If either directory is already there, the command stops. First check whether another build is still running. Inspect both directories before moving anything. The old one could hold the last complete build. Move leftover work to a separate safe folder and [check](check.md) the project before retrying.

## Build functions for a JavaScript host

If the package is a source library, `build` returns status 2 and prints this message.

```text
This package is a library. It is installed with its sources, so there is nothing to build. Use check.
```

To produce JavaScript for a host, name the functions the host needs. This example tests a price calculation from an ES module.

```json {file="tsonic.json" project="price" target="js"}
{ "targets": { "js": { "exports": { "src/price.ts": ["net"] } } } }
```

```ts {file="price.ts" project="price" target="js"}
export function net(price: int32, discount: int32): int32 {
    return price - discount;
}
```

```js {file="check.mjs" project="price" target="js"}
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const { entries } = JSON.parse(readFileSync("out/js/manifest.json", "utf8"));
const { module, name } = entries[0];
const price = await import("./out/js/" + module);
assert.equal(price[name](300, 25), 275);
```

```sh {project="price" target="js"}
npx tsonic-js build
node check.mjs
```

The [JavaScript calling conventions](../modules/embedding.md) explain the manifest and how the host supplies arguments.
