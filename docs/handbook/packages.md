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

The package has to stand in the `package.json` of your own package, which `npm install` does. If a package has no types itself, install those from `@types` too, such as `@types/ms` for `ms`.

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

If `@tsonic/node-js` is installed, all names with `node:` come from it. A module that it does not have, such as `node:zlib`, is then `LINK07`. For such a module, use `@types/node` in a program without `@tsonic/node-js`.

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

## Values

Tsonic does not know when a value in a package changes. So an exported value is read with a call, which gives the value at this moment.

```ts sketch
import { EOL } from "node:os";
import { argv } from "node:process";

export function example(): string {
    return `${argv().count}${EOL()}`;
}
```

## What the types become

| In the package | In Tsonic |
| --- | --- |
| `number`, `string`, `boolean` | `float64`, `string`, `boolean` |
| `T \| undefined`, `T \| null` | `T \| null` |
| `T[]` | a [slice](slices.md) as an input, a list as a result |
| `Uint8Array`, `Buffer` | `Slice<uint8>` as an input, `uint8[]` as a result |
| `Promise<T>` | [`Task<T>`](async.md) |
| `any`, `unknown` | [`Unknown`](external.md#values-without-a-known-type) |
| an object with options | a class with these fields |
| an exception | an [error](failure.md) that can be caught |

Options are an object of a class of the package. Fields that are not set are not passed.

```ts sketch
import * as fs from "node:fs";

export function clean(folder: string): void {
    let options = new fs.RmOptions();
    options.recursive = true;
    options.force = true;
    fs.rmSync(folder, options);
}
```

A type without a name in the package is called after its place, such as `readFileSync_options` for the input `options` of `readFileSync`.

Some things have no form in Tsonic, for example an object with any keys. The compiler leaves them out. An import or a use of such a name is an error that gives the reason, and the rest of the package can be used.
