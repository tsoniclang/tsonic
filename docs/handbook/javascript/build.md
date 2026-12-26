---
title: "Install and build"
description: "Generate ES modules for Node. Run a program, load a library or use the same build in workers."
spec: ["lld/13-modules.md", "lld/21-command.md", "BOUNDARIES.md"]
---

## Install and run

Use Node 26 starting with 26.13.1 on a [supported build host](../start/install.md). Start in an empty directory. If you already have a `package.json`, skip the first line.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/javascript
npx tsonic new
npx tsonic check
npx tsonic build
node out/js/start.mjs
```

If you have several backends, use `npx tsonic new js`. The empty application exits without printing anything. [Run a first program](../start/install.md#print-a-first-line) adds a console and a price calculation.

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

Keep `package.json` at the project root. Install only the [libraries](libraries.md) the application uses. For example, `npm install @tsonic/node-js` supplies `node:fs`. A [native file](../modules/native-files.md) such as `src/scan.mjs` exports the implementation of a declaration in `src/scan.ts`. Its contract goes in `src/scan.rules.json`.

Keep these files and the installed dependencies where the generated imports can reach them. A build may refer to a file by its path when the installed package does not export it. Rebuild after relocating such a package. The runtime environment here is Node. Browser compatibility is outside this target's contract.

## Follow a failure

Start with the file and line in the [compiler message](../start/diagnostics.md). After the language checks, the target also checks [JavaScript calls and tasks](limits.md). For example, a task left in a local variable can give `JS_ASYNC01`. Await it if later work depends on its result.
