---
title: "Install and build"
description: "Generate ES modules for Node. Run a program, load a library or use the same build in workers."
spec: ["LANGUAGE.md", "../../cli/command/design/21-command.md", "BOUNDARIES.md"]
---

## Setup

### 1. Platform

Use Node 26 starting with 26.13.1 on a [supported build host](../start/install.md). In an empty folder run [npm init](https://docs.npmjs.com/cli/v11/commands/npm-init/). Skip this step for an existing npm project.

```sh
npm init -y
```

### 2. Tsonic

Use `npx tsonic help js` after installation to print the setup steps and the address of this page.

Install the console and Node libraries for `js:` and `node:` imports. The empty program itself needs neither library. The command `new` writes `tsonic.json`, `src/main.ts` and `tsconfig.json`.

`npx tsonic build` writes the target files, prints the next command and stops. Run Node yourself. Keep platform options in `package.json`. Tsonic passes no options to the platform tool. To [add a second target](../command-line/new.md#keep-existing-files), keep your existing source and edit `targets`.

```sh
npm install --save-dev tsonic @tsonic/javascript
npm install @tsonic/common @tsonic/globals-js @tsonic/node-js
npx tsonic new js
```

The settings also [turn on the common library](../start/install.md#turn-on-the-common-library).

## Build

### 1. Tsonic writes the files

```sh
npx tsonic check
npx tsonic build
```

### 2. The platform builds them

```sh
node out/js/start.mjs
```

The empty application exits without printing anything. [Run a first program](../start/install.md#print-a-first-line) adds a console and a price calculation.

## Choose the output

The simple setting is `"targets": ["js"]`. To change the output directory or enable shared storage for workers, give `js` an object.

```json
{
    "main": "src/main.ts",
    "targets": {
        "js": { "output": "build/server", "worker": true }
    }
}
```

After a build with these settings, run `node build/server/start.mjs`. Use [worker mode](embedding.md#use-the-same-output-in-workers) when sharing atomic cells or mutexes with workers. Use the same build in every worker.

For an application the output includes `start.mjs`, the generated modules, a runtime and `manifest.json`. A [library for a Node host](first-library.md) uses `exports` in place of a program entry. The host reads the manifest to find the generated names. A [source library](../modules/writing-libraries.md) ships its Tsonic files instead.

## Install program dependencies

Keep `package.json` at the project root. Install only the [libraries](libraries.md) the application uses. For example, `npm install @tsonic/node-js` supplies `node:fs`. A [native file](../modules/native-files.md) such as `src/native/scan.js` exports the implementation of a declaration in `src/scan.js.ts`. Write its contract directly above the declaration with `attr(native({ … }))`.

Keep these files and the installed dependencies where the generated imports can reach them. A build may refer to a file by its path when the installed package does not export it. Rebuild after relocating such a package. The runtime environment here is Node. Browser compatibility is outside this target's contract.

## Follow a failure

Start with the file and line in the [compiler message](../start/diagnostics.md). After the language checks, the target also checks [JavaScript calls and tasks](limits.md). For example, a task left in a local variable can give `JS_ASYNC01`. Await it if later work depends on its result.
