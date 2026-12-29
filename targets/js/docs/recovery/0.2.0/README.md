# Tsonic for JavaScript

Check Tsonic source and compile it to standalone Node.js ES modules. Tsonic uses TypeScript syntax with fixed-width numbers, checked ownership and explicit mutable references. The `tsonic-js` command and the JavaScript API include the same frontend and emitter.

## Compile a library

In a new directory with Node.js and npm, run the commands below. Use Node 22.18, 24.24 or 26.13, or a later release of the same major version. We tested on Linux x64 with Node 22.18.0, 22.24.0, 24.24.0 and 26.13.1. The package is prebuilt. Installation and compilation need no TypeScript, build scripts or starting compiler.

```sh
npm install --save-dev @tsonic/javascript@0.2.0
cp node_modules/@tsonic/javascript/examples/tick.ts tick.ts
npx tsonic-js --out out/pixel --library tick.ts --export tick
```

Choose a new output directory for each invocation. The example passes a mutable field into a helper.

```ts
export class Pixel {
    red: int32;

    constructor(red: int32) {
        this.red = red;
    }
}

function advance(target: mut<int32>): void {
    target += 1;
}

export function tick(pixel: mut<Pixel>): int32 {
    advance(pixel.red);
    return pixel.red;
}
```

## Call the generated module

Save the following as `call.mjs` next to `tick.ts` and run `node call.mjs`.

```js
import { readFile } from "node:fs/promises";

const url = new URL("./out/pixel/manifest.json", import.meta.url);
const manifest = JSON.parse(await readFile(url, "utf8"));
const entry = manifest.entries.find(item => item.name === "tick");
const library = await import(new URL(entry.module, url));
const pixel = { red: 41 };
console.log(library[entry.name](pixel), pixel.red);
```

The output is `42 42`. The caller passes the pixel directly. Updating the field through `advance` changes the original pixel and `tick` returns its new value. The generated library runs independently of the compiler. Keep the output files together and supply any external providers declared by your own project.

## Use the compiler API

For an application that embeds the compiler, install `@tsonic/javascript@0.2.0` as a regular dependency and use `import * as compiler from "@tsonic/javascript"`. Create inputs, check them and emit from one compiler instance. The package includes TypeScript declarations for its ESM exports.

[Compiler guide](https://github.com/tsoniclang/tsonic/blob/e516cbedfe41079f86e44dccb8473f5392f4ded5/docs/README.md) · [Embedding and calling conventions](https://github.com/tsoniclang/tsonic-javascript/blob/2d2cfb5fad10942e4f2091e89132cffcbf380807/README.md#embedding) · [Source examples](https://github.com/tsoniclang/tsonic-javascript/tree/2d2cfb5fad10942e4f2091e89132cffcbf380807/examples)

MIT licensed. See the included LICENSE for the target and frontend notices.
