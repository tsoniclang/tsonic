---
title: "Starting a package with new"
description: "Create a JavaScript application or source library in the current folder. See which files the command writes and which existing files it leaves alone."
spec: ["lld/21-command.md", "lld/13-modules.md"]
---

## Run the compiler in the project folder

Use Node 26 starting with 26.13.1. In a project with its own `package.json`, the compiler package for the JavaScript target is a development dependency.

```sh
npm install --save-dev @tsonic/javascript@0.3.0
```

Its command is `tsonic-js`. Check the version and see the available commands.

```sh {project="version"}
npx tsonic-js --version
npx tsonic-js --help
```

Version 0.3.0 prints `tsonic-js 0.3.0`. The optional launcher package `tsonic@0.3.0` also accepts `npx tsonic js --version` when both packages are installed.

## Make an application

Run `new` in the directory that will contain the package. It takes no directory argument. The following commands create the files, build the empty program and run it.

```sh {project="app"}
npx tsonic-js new
npx tsonic-js build
node out/js/start.mjs
```

| File | What to put there |
| --- | --- |
| `src/main.ts` | The first function your program runs |
| `tsonic.json` | The [entry file and targets](../modules/settings.md) |
| `package.json` | npm dependencies and scripts |
| `tsconfig.json` | TypeScript editor settings |

The starting function has no instructions, so the program prints nothing. The compiler reads `tsonic.json`. Its meaning does not depend on the options in `tsconfig.json`.

## Fill in the entry function

Here is a complete small application with the default paths. The entry is `main` in `src/main.ts`. It checks the sum of a delivery and a pickup.

```json {file="tsonic.json" project="delivery"}
{ "main": "src/main.ts", "targets": ["js"] }
```

```ts {file="main.ts" project="delivery"}
export function main(): void {
    const delivery = 8;
    const pickup = 4;
    if (delivery + pickup !== 12) throw new Error("Wrong total");
}
```

```sh {project="delivery"}
npx tsonic-js check
npx tsonic-js build
node out/js/start.mjs
```

## Make a library

Run the next commands in a separate folder. `--library` takes the name a Tsonic caller will import. The command makes an empty `src/index.ts` and sets `name` in place of `main`.

```sh {project="fare"}
npx tsonic-js new --library fare
npx tsonic-js check
```

Add exported functions to the index or [pass names on](../modules/reexports.md) from other files. A [source library](../modules/writing-libraries.md) is checked on its own and built with its callers.

## Keep existing files

When the settings already name this target, another `new` fills in missing platform files. It preserves existing ones. This package keeps its own npm name and source.

```json {file="package.json" project="existing"}
{ "name": "shop", "private": true, "type": "module" }
```

```json {file="tsonic.json" project="existing"}
{ "main": "src/shop.ts", "targets": ["js"] }
```

```ts {file="shop.ts" project="existing"}
export function main(): void {}
```

```sh {project="existing"}
npx tsonic-js new
npx tsonic-js check
```

If `tsonic.json` already exists but leaves out the requested target, add it to `targets` first. If there are no settings and the starter source already exists, the command stops without writing files. Keep the existing source and write the [settings](../modules/settings.md) for it.
