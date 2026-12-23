# Packages from npm

A program for JavaScript can import packages from npm and the modules of Node. The compiler reads the types of a package, its `.d.ts` files. It never reads or runs the code of the package.

```sh
npm install dayjs
```

```ts sketch
import { dayjs } from "dayjs";
import type { Dayjs } from "dayjs";

export function label(day: Dayjs): string {
    return day.format("DD.MM.YYYY");
}

export function example(): string {
    return label(dayjs("2026-12-24"));
}
```

The package has to stand in the `package.json` of your own package, which `npm install` does. If a package has no types itself, install those from `@types` too, such as `@types/semver` for `semver`. The types of many packages need `@types/node` as well.

A program that imports such a package can only be built for JavaScript.

## Modules of Node

There are two ways to get `node:fs`, `node:path` and the others.

| Installed | What the program gets |
| --- | --- |
| `@tsonic/node-js` | A library in Tsonic with a part of the interface of Node. Its [scope](https://github.com/tsoniclang/node-js/blob/main/docs/scope.md) lists the functions. |
| `@types/node` | The types of Node itself, with everything that the compiler can use |

```sh
npm install @tsonic/node-js
```

If `@tsonic/node-js` is installed, all names with `node:` come from it. A module that it does not have, such as `node:zlib`, is then `LINK07`. For such a module, use `@types/node` in a program without `@tsonic/node-js`. Both can be installed together, because other packages use `@types/node` for their types.

`console`, `Math` and `Date` are in the library `@tsonic/globals-js`. Its module is called `js:globals`.

```sh
npm install @tsonic/globals-js
```

```ts sketch
import { console } from "js:globals";

export function main(): void {
    console.log("Hello");
}
```

With `"ambient": ["js:globals"]` in `tsonic.json`, these names [need no import](modules.md#names-from-a-library-in-every-file).

## The default export

There is no `import a from`. What a package exports as its default gets a name, and is imported like every other export: `import { dayjs } from "dayjs"`.

1. It has the name of its declaration in the types of the package. For `export default function greet()` that is `greet`.
2. If the declaration has no name, or another export has this name already, it is the last part of the name in the import, with `_` for each character that a name cannot have: `cool_words` for `@scope/cool-words`.

## What the types become

| In the package | In Tsonic |
| --- | --- |
| `number`, `string`, `boolean` | `float64`, `string`, `boolean` |
| `T \| undefined`, `T \| null` | `T \| null` |
| `T[]` | a [slice](slices.md) as an input, a list as a result |
| `Uint8Array`, `Buffer` | `Slice<uint8>` as an input, `uint8[]` as a result |
| `Promise<T>`, `T \| Promise<T>` as a result | [`Task<T>`](async.md) |
| `any`, `unknown` | [`Unknown`](external.md#values-without-a-known-type) |
| an object with options | a class with these fields |
| an exception | an [error](failure.md) that can be caught |

A type without a name in the package is called after its place, such as `readFileSync_options` for the input `options` of `readFileSync`.

### Values and fields

An exported value and a field of an object of the package are read with a call. It gives the value at this moment, because the package can change it.

```ts sketch
import { fetch } from "node-fetch";
import { EOL } from "node:os";

export async function status(url: owned<string>): Task<string> {
    const response = await fetch(url);
    return `${response.status()}${EOL()}`;
}
```

### Options

Options are an object of a class of the package. Its fields are set as usual. Those that are not set are not passed.

```ts sketch
import { format, Options } from "prettier";

export async function tidy(source: owned<string>): Task<string> {
    let options = new Options();
    options.parser = "babel";
    options.semi = false;
    return await format(source, options);
}
```

### Classes with type parameters

The name of such a class means the class with its default types, and `Unknown` where a parameter has no default: `new EventEmitter()` with `eventemitter3`. If the package itself writes the class with other types, that choice is a class of its own, named after them: `Box<string>` is `Box_string`, and a program can import this name.

### Results that come later

A function whose result is a value or a promise for it gives a `Task`: `const html = await parse(text);` with `parse` from `marked`.

Some packages return a promise that has methods of its own. Such an object keeps its methods, and `asBase()` gives the task:

```ts sketch
import { got } from "got";

export async function page(url: owned<string>): Task<string> {
    return await got(url).text().asBase();
}
```

### Values of any kind

Where a package takes `any` or `unknown`, `Unknown.from` makes the argument from a text, a truth value, a number or `null`: `stringify(Unknown.from("x"))` with `stringify` from `yaml`.

## What cannot be used directly

These things cannot be used directly:

| In the package | For example in |
| --- | --- |
| Classes and functions whose types the program would have to choose. `new Box<string>()` is `SIG03`. | fastify, koa, axios, rxjs |
| Objects that can be called and also have members | chalk, yargs |
| Options with a list, a function or other options in a field | react, esbuild |
| A text with a pattern, such as `` `${number} days` `` | ms |

In most cases the finding is `LINK10` with the reason:

```ts sketch
import { e } from "express";
```

```text
src/main.ts:1:10 LINK10 "e" The library has this, but it cannot be used from Tsonic, or this call could mean a form of it that cannot be used. the result is a function with several signatures
```

If an object can be called and also has members, the call can work and the members are missing. `chalk().blue("Hello")` is `FIELD04`.

The rest of the package can be used. For what is missing, write a native file.

## A native file for a package

A [native file](external.md) is a module in JavaScript that belongs to a module of the program. It calls the package and gives the program only the functions that it needs. This example does it for express.

```sh
npm install express
```

`native.ts` declares two classes for the objects of express, and four functions. The program can hold these objects and pass them on, but it cannot look inside.

```ts file src/native.ts
@reference
export class App { private constructor() {} }

@reference
export class Reply { private constructor() {} }

export declare function app(): App;
export declare function get(app: App, path: string, answer: owned<(id: string, reply: Reply) => void>): void;
export declare function send(reply: Reply, text: string): void;
export declare function listen(app: App, port: int32): void;
```

`native.mjs` does the work. The program needs only the `id` of a request, so `get` passes that and not the request.

```js file src/native.mjs
import express from "express";

export const app = () => express();
export const get = (app, path, answer) => {
    app.get(path, (request, response) => answer(request.params.id ?? "", response));
};
export const send = (reply, text) => { reply.send(text); };
export const listen = (app, port) => { app.listen(port); };
```

`native.rules.json` says how the functions behave. The compiler cannot find this out and trusts it.

```json file src/native.rules.json
{
    "app": { "reenters": false, "thread": "program", "requires": "nothing" },
    "get": {
        "reenters": false, "thread": "program", "requires": "nothing",
        "inputs": [{ "escapes": "no" }, {}, { "calls": ["later", "repeated"], "accepts": "native" }]
    },
    "send": {
        "reenters": false, "thread": "program", "requires": "nothing",
        "inputs": [{ "escapes": "no" }, {}]
    },
    "listen": {
        "reenters": false, "thread": "program", "requires": "nothing",
        "inputs": [{ "escapes": "no" }, {}]
    }
}
```

- `"reenters": false`: the function does not call back into the program before it returns. `get` only stores `answer`.
- `"thread": "program"`: the function must be called on the thread of the program, because express belongs to it.
- `"requires": "nothing"`: the caller has to make sure of nothing, so no call needs `unsafe`.
- `inputs` has one object for each parameter. For a text or a number, `{}` is enough.
- `"escapes": "no"`: the function borrows the object and its result does not refer to it.
- `"calls": ["later", "repeated"]`: express calls `answer` after `get` has returned, and once for each request. So `answer` is `owned`.
- `"accepts": "native"`: express handles an error that `answer` throws.
- `fails` is missing. So the compiler assumes that each function can throw.

[External functions](external.md#the-rules) has the table of all rules.

```ts file src/main.ts
import { app, get, listen, send } from "./native.ts";

export function main(): void {
    const server = app();
    get(server, "/users/:id", (id, reply) => { send(reply, `User ${id}`); });
    listen(server, 3000);
}
```

```json file tsonic.json
{ "main": "src/main.ts", "targets": ["js"] }
```

```sh run
npx tsonic-js build
node out/js/start.mjs
```

`http://localhost:3000/users/7` now answers `User 7`.
