# Installing and running

This chapter describes 0.3.0. The published package is still 0.2.0 and has a [different command line](https://www.npmjs.com/package/@tsonic/javascript/v/0.2.0).

The compiler for JavaScript is an npm package. Node 26 is supported from 26.13.1. Each later LTS line, starting with Node 28, is added after it passes the tests.

```sh
npm install --save-dev @tsonic/javascript
```

The command is `tsonic-js`. It works on the package in the current folder.

| Command | Does |
| --- | --- |
| `tsonic-js new` | Makes a program, or adds the files for JavaScript to a package. It never changes a file. |
| `tsonic-js new --library NAME` | Makes [a library](#a-library) |
| `tsonic-js check` | Checks the package without writing any output |
| `tsonic-js build` | Checks the package and writes the output |

`check` and `build` stop after 200 errors. `--diagnostics COUNT` changes this number.

## A program

A program has one exported function called `main`, without parameters and without a result. A program that waits for something has [`async function main(): Task<void>`](../concurrency/async.md#a-program-that-waits).

`tsonic-js new` makes `src/main.ts` and `tsonic.json`, and also `package.json` for Node and `tsconfig.json` for the editor if they are not there.

```ts file hello/src/main.ts
export function main(): void {
}
```

```json file hello/tsonic.json
{
    "main": "src/main.ts",
    "targets": ["js"]
}
```

`tsonic-js build` writes the output to `out/js` and says how to start it.

```sh
npx tsonic-js build
node out/js/start.mjs
```

Each module of the output has a source map beside it. `start.mjs` switches the maps on, so an error of a program shows the file and the line of the `.ts` source. The text of the source is not in the map.

The compiler begins with the file in `main` and reads every file that this one imports. No list of files is needed.

Some libraries, such as `@tsonic/globals-js`, contain functions in JavaScript. The output imports these from `node_modules`, so the packages in `dependencies` have to be installed where the program runs.

The language itself has no way to print or to read a file. These operations come from [libraries](../libraries/packages.md) such as `node:fs`, or from [external functions](../libraries/external.md).

## Functions for JavaScript

A package without `main` can give functions to code in JavaScript. Save this as `src/lib.ts`:

```ts file add/src/lib.ts
export function add(a: int32, b: int32): int32 {
    return a + b;
}
```

`tsonic.json` names the functions, for each file:

```json file add/tsonic.json
{
    "targets": {
        "js": { "exports": { "src/lib.ts": ["add"] } }
    }
}
```

After `npx tsonic-js build`, the folder `out/js` has ES modules and a `manifest.json`, which says which module has which function.

```js file add/call.mjs
import { readFileSync } from "node:fs";

const { entries } = JSON.parse(readFileSync("out/js/manifest.json", "utf8"));
const { module, name } = entries.find(entry => entry.name === "add");
const library = await import(`./out/js/${module}`);
console.log(library[name](40, 2));   // 42
```

[Calling Tsonic from JavaScript](../libraries/embedding.md) says how each kind of value is passed.

The output does not switch on the source maps of a program in JavaScript that loads it. To see the lines of the `.ts` files in errors, start Node with `--enable-source-maps`, or call `setSourceMapsSupport(true, { nodeModules: true })` of `node:module` before the import.

## A library

A library is a package for other programs in Tsonic. It is installed with its sources, so it is checked and not built.

```sh
npm install --save-dev @tsonic/javascript
npx tsonic-js new --library acme
npm pkg set name=acme version=0.1.0
npx tsonic-js check
```

`new` writes the name into `tsonic.json` and makes `src/index.ts`. Give the library a name and a version in `package.json` for publication on npm. Libraries that this one uses belong in its `dependencies`.

A program installs it like any other package, from npm or from a folder:

```sh
npm install ../acme
```

The module `src/index.ts` is imported as `acme`, and `src/net/http.ts` as `acme/net/http`. For these names the `name` in `tsonic.json` counts, not the one in `package.json`.

For a library whose sources and native files are all under `src`, put `"files": ["src", "tsonic.json"]` in `package.json`. npm also includes `package.json` and files such as the README and license. Use `npm pack --dry-run` to see the list.

## Settings

All settings are in `tsonic.json`. The same package gives the same output for everybody.

| Field | Meaning |
| --- | --- |
| `main` | The file with `main`. Without it a package can be a library for Tsonic or export functions to JavaScript. |
| `targets` | The targets that the package is made for: a list, or an object with the settings of each target |
| `source` | The folder with the sources. The default is `src`. |
| `output` | The folder for the output. The default is `out/{target}`. |
| `name` | The name under which other packages import a library. A library that is installed needs it. |
| `ambient` | Modules of libraries whose names need no import |
| `internal` | Modules that [only this package can import](../basics/modules.md#modules-that-only-the-package-can-import) |
| `files` | Where the [file for one target](../reference/targets.md#a-file-for-one-target) is. The default is `{path}.{target}`, and `{target}/{path}` puts these files into a folder of their own. |
| `native` | Where [native files](../libraries/external.md) are. The default is `{path}`, beside the module. |

| Setting of `js` | Meaning |
| --- | --- |
| `exports` | The functions for JavaScript, for each file. The path is that of the [file for all targets](../reference/targets.md#a-file-for-one-target). |
| `worker` | `true` makes output for a [Node worker](../libraries/embedding.md#workers), which can share a `Shared`, an `Atomic` and a `Mutex` with other workers. A program with one thread does not need it. |

The build replaces a folder of output only if the command wrote it. It does not touch another folder with this name.

## Errors

An error has a position, a code and the text it is about.

```ts fails BODY03
export function total(count: uint32, extra: int32): uint32 {
    return count + extra;
}
```

```errors
return count + extra;
               ^ BODY03 expected uint32 found int32 An operand has an incompatible type for this operation.
```

[Compiler errors](../reference/errors.md) lists all codes. If checking fails, the build writes no output.

## Editors

Tsonic files end in `.ts`, so an editor shows them as TypeScript. The TypeScript language service does not know the rules of Tsonic and will mark correct code as wrong. Turn off its error checking for these files. There is no Tsonic language server yet.
