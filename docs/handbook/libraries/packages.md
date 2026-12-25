# Libraries and packages

A program gets everything outside the language from libraries: files, the screen, the network. There are libraries in Tsonic, the modules of the platform, and packages from npm, which a program reaches through a native file.

## Modules of Node

The names `node:fs`, `node:path` and the others belong to a library in Tsonic, `@tsonic/node-js`. It has the same names and types on every platform, and its functions give the results of Node.

```sh
npm install @tsonic/node-js
```

Without it, an import of `node:fs` is `LINK07`. The message says that no installed library has the name.

`console`, `Math` and `Date` are in the library `@tsonic/globals-js`. Its module is called `js:globals`. The functions give the results of JavaScript on every platform: `Math.round(2.5)` is 3.

```sh
npm install @tsonic/globals-js
```

```ts sketch
import { console } from "js:globals";

export function main(): void {
    console.log("Hello");
}
```

With `"ambient": ["js:globals"]` in `tsonic.json`, these names [need no import](../basics/modules.md#names-from-a-library-in-every-file).

## The platform itself

Without the prefix, `"fs"`, `"path"` and the others are the modules of Node itself. A program that imports them can only be built for JavaScript. The compiler reads their types, which come from a package of their own:

```sh
npm install --save-dev @types/node
```

```ts sketch
import { statSync } from "fs";
import { EOL } from "os";

export function report(path: string): string {
    return `${path}: ${statSync(path).size()}${EOL()}`;
}
```

| In the types of Node | In Tsonic |
| --- | --- |
| `number`, `string`, `boolean` | `float64`, `string`, `boolean` |
| `T \| undefined`, `T \| null` | `T \| null` |
| `T[]` | a [slice](../collections/slices.md) as an input, a list as a result |
| `...paths: string[]` | an [input for the remaining arguments](../basics/functions.md) with the type `Slice<string>`: `join(a, b)`, `join(...parts)`. With `any` it is `Slice<Unknown>`. |
| `Uint8Array`, `Buffer` | `Slice<uint8>` as an input, `uint8[]` as a result |
| `Promise<T>` as a result | [`Task<T>`](../concurrency/async.md) |
| `any`, `unknown` | [`Unknown`](external.md#values-without-a-known-type). `Unknown.from` makes one from a text, a truth value, a number or `null`. |
| an object with options | a class with these fields. Those that are not set are not passed. |
| an exception | an [error](../failure/errors-in-programs.md) that can be caught |

- An exported value and a field of an object are read with a call, as `EOL()` and `size()` above. It gives the value at this moment, because the platform can change it.
- A type without a name is called after its place, such as `readFileSync_options` for the input `options` of `readFileSync`.
- What has no form in Tsonic is left out. Using it is `LINK10` with the reason. A native file can call it.
- A few modules of Node have only a name with the prefix, such as `node:sqlite`. If the library does not have such a module, a native file can import it.

## A wrapper for a package

The compiler does nothing for packages from npm. A [native file](external.md) is a module in JavaScript that belongs to a module of the program. For a package from npm, it is a small wrapper: it calls the package and gives the program only the functions that it needs. This example does it for express.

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
