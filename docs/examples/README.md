# A pixel from source to Node

[Compiler guide](../README.md) / First program

A pixel starts with a red channel of 41. A helper accepts a writable integer and increments it. Follow that one write through the frontend and into the JavaScript that a caller receives.

| File | Role |
| --- | --- |
| [tick.ts](tick.ts) | Library containing the value class, private helper and public operation |
| [main.ts](main.ts) | Application root that imports the library |
| [inspect.mjs](inspect.mjs) | Node client of the frontend that prints entry and exit facts |
| [call.mjs](call.mjs) | Node client of the emitted library that reads its manifest |

## 1. Read the source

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

`mut<int32>` gives `advance` exclusive access to the caller's integer. The argument is written `pixel.red`. The call changes that field in place. The result of `tick` is an independent integer.

[main.ts](main.ts) imports `"./tick.js"`. Supply the source file `tick.ts` in the project. The frontend resolves the logical name before any output file exists.

## 2. Inspect the application

Use Node 26.13.1 on Linux x64 for the compiler build. The build downloads
and verifies the [starting compiler](../guide/rebuild.md#starting-compiler).
For offline use, set `TSONIC_BOOTSTRAP` to the downloaded npm tarball.
The resulting package runs without the archive or any compiler dependencies.

```sh
node scripts/build.mjs
node docs/examples/inspect.mjs
```

The example compiles [inspect.ts](inspect.ts) as an ordinary Tsonic client.
The Node launcher loads the resulting checker and reader together. Keep
the output directory to reuse it in another process. The compiler prints
its build summary before the observations.

The reader supplies both files with the same package identity, selects `main.ts` as the root and calls `checkSource`. The entry observation should read as follows.

```text
Entry main returns Void
```

The remaining lines name concrete entries, count exits and cleanup actions, and identify writable arguments. Look for these two expected observations, in whichever order the entries are visited.

```text
main -> tick pixel MutArgument Whole
tick -> advance pixel.red MutArgument Whole
```

The second line shows that the entire **selected field** is writable. The argument text comes from the original span. The grant and the distinction between a whole place and a narrowed union payload come from the checked use. The frontend does not yet decide whether JavaScript needs a selector argument.

The script also shows how to report a malformed project, exhausted budget or source error. See [the API walkthrough](../guide/frontend.md) for what can be read from each result.

## 3. Emit a library

Use sibling checkouts called `tsonic` and [`tsonic-javascript`](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/README.md). Build the frontend first. Install the target after that build because it copies the host package. Keep the current directory at the frontend root.

```sh
npm --prefix ../tsonic-javascript ci --ignore-scripts
npm --prefix ../tsonic-javascript run build
node ../tsonic-javascript/dist/driver.js --out .temp/pixel-lib \
  --library docs/examples/tick.ts --export tick
```

Use a fresh destination each time. Here only `tick.ts` is needed. The library manifest contains this entry. The [target example](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/tick.ts) uses the same convention.

```json
{
  "module": "module0.mjs",
  "name": "tick",
  "parameters": ["Direct"],
  "result": "Direct"
}
```

The emitted module shows how the field reaches the helper. The module name and private helper spelling are implementation details.

```js
function tick(pixel) {
    advance(pixel);
    return pixel["red"];
}

function advance(target) {
    target["red"] = ((target["red"] + 1) | 0);
}

export { tick };
```

The compiler knows every call to this helper selects `red`. It passes the pixel directly and uses the known key. The final `| 0` implements wrapping signed 32-bit addition. [Levels](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/levels.ts) shows the case where the key depends on a runtime comparison.

## 4. Call the export

```sh
node docs/examples/call.mjs .temp/pixel-lib
```

The caller resolves the emitted module relative to `manifest.json` and passes `{ red: 41 }`. **Expected** console output follows.

```text
{ result: 42, red: 42 }
```

## 5. Emit an application

```sh
node ../tsonic-javascript/dist/driver.js --out .temp/pixel-app \
  --app docs/examples/main.ts docs/examples/tick.ts
node .temp/pixel-app/start.mjs
```

Here the launcher calls `main`, which discards the return value. Expect no console output. A library has no launcher. Its consumer decides when to call each export.

> On 22 December 2026 the [verified pair](../guide/rebuild.md) produced both grants above. The library caller printed `{ result: 42, red: 42 }` and the application exited successfully without output.

[Next · Values and control flow →](../guide/language.md) · [All examples](../guide/examples.md)
