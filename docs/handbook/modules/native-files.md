---
title: "Writing a native file"
description: "Connect a Tsonic application to JavaScript code. Pass text, bytes and callbacks across the boundary without changing their ownership."
spec: ["lld/13-modules.md", "lld/14-descriptions.md", "BOUNDARIES.md"]
---

## Choose where the code lives

A native file contains the implementation of [external declarations](external.md). On JavaScript use an ES module with the same name and the extension `.mjs`. Here a scanner takes a line of text and calls a function once for each nonempty word.

```ts {file="scan.ts" project="words"}
export declare function scan(line: string, visit: (word: string) => void): int32;
```

```js {file="src/scan.mjs" project="words"}
export function scan(line, visit) {
    let count = 0;
    for (const word of line.split(" ")) {
        if (word === "") continue;
        visit(word);
        count++;
    }
    return count;
}
```

The native file runs in the host when the program loads. Loading must have no observable side effect. A failure while loading it happens before `main`. Keep program work inside functions so that a Tsonic caller can [catch a failure](../errors/throwing.md).

## Describe the callback

`scan` calls `visit` during the call, possibly many times, on the program thread. It never saves the callback. It lets an error from `visit` escape. These choices determine the second entry in `inputs`.

```json {file="src/scan.rules.json" project="words"}
{
    "scan": {
        "thread": "program",
        "requires": "nothing",
        "inputs": [
            {},
            {
                "escapes": "no",
                "calls": ["during", "repeated"],
                "accepts": "passes"
            }
        ]
    }
}
```

A callback that can run `"later"` must be safe to keep. Pass it by ownership. `"overlapping"` allows calls before a previous call ends, so the callback cannot rely on exclusive access to a capture. A callback marked `"foreign"` could run on another thread. The compiler currently refuses that handoff.

For `accepts`, `"native"` leaves a failure to the host. `"passes"` sends it through the calling operation. `"no"` requires a callback that cannot throw. State only what the implementation guarantees.

## Check the callback in both directions

Return the number of visits. Then reject a particular word from inside a second callback. The handler around `scan` receives the same error.

```ts {file="main.ts" project="words"}
import { scan } from "./scan.ts";

function countWords(line: string): int32 {
    return scan(line, (word: string): void => {
        if (word === "") throw new Error("Empty word");
    });
}

function validate(line: string): string {
    try {
        scan(line, (word: string): void => {
            if (word === "stop") throw new Error("Interrupted");
        });
        return "Accepted";
    } catch (error) {
        return error.message;
    }
}

export function main(): void {
    if (countWords("one  two three") !== 3) throw new Error("Count");
    if (validate("go now") !== "Accepted") throw new Error("Valid line");
    if (validate("go stop") !== "Interrupted") throw new Error("Stop");
}
```

```json {file="tsonic.json" project="words"}
{ "main": "src/main.ts", "targets": ["js"] }
```

```sh {project="words"}
npx tsonic-js build
node out/js/start.mjs
```

## Use the JavaScript representation

| At the declaration | In the JavaScript implementation |
| --- | --- |
| Integers through 32 bits and floats | `number` |
| 64-bit integers | `bigint` |
| `string`, `boolean` and `null` | The same values |
| Byte array or list | `Uint8Array` |
| Byte slice | A `Uint8Array` view of those bytes |
| Other arrays and lists | Array |
| Other slices | An object with `data`, `start` and `count` |
| Record | An object with the named fields |
| Function | A callable function |
| Task | Promise |
| Sequence | Iterator |
| Async sequence | Async iterable |
| `Error` | JavaScript `Error` |

The file may use a borrowed slice only during the call. An ordinary `mut` input other than a slice arrives as two arguments, the storage object and a key. See [calling from JavaScript](embedding.md) for this convention. Treat internal objects such as maps as opaque and only pass them on.

## Read some bytes

A byte slice lets the native function read just the requested region. Here the JavaScript loop counts line breaks without keeping the array.

```ts {file="lines.ts" project="bytes"}
export declare function countBreaks(bytes: Slice<uint8>): uint32;

export function main(): void {
    const data: uint8[] = [65, 10, 66, 10];
    if (countBreaks(data.slice(0)) !== 2) throw new Error("Lines");
}
```

```json {file="src/lines.rules.json" project="bytes"}
{
    "countBreaks": {
        "thread": "any", "requires": "nothing",
        "inputs": [{ "escapes": "no" }]
    }
}
```

```js {file="src/lines.mjs" project="bytes"}
export function countBreaks(bytes) {
    let lines = 0;
    for (const byte of bytes) if (byte === 10) lines++;
    return lines;
}
```

```json {file="tsonic.json" project="bytes"}
{ "main": "src/lines.ts", "targets": ["js"] }
```

```sh {project="bytes"}
npx tsonic-js build
node out/js/start.mjs
```

The output refers to the native file where it lives. Keep that file in the same relative location when moving the program. A [package setting](settings.md) can move native files into target folders. The rules file stays beside the declaration.
