---
title: "Writing a native file"
description: "Connect a Tsonic application to JavaScript or Mojo code. Pass text, bytes and callbacks across the boundary without changing their ownership."
spec: ["lld/13-modules.md", "lld/14-descriptions.md", "BOUNDARIES.md"]
---

## Choose where the code lives

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

A native file contains the implementation of [external declarations](external.md). On JavaScript use an ES module with the same name and the extension `.mjs`. On Mojo use `.mojo` and add `__init__.mojo` to the package folder. Here a scanner takes a line of text and calls a function once for each nonempty word.

```ts {file="scan.ts" project="words"}
export declare function scan(
    line: string,
    visit: (word: string) => void
): int32;
```

```js {file="src/scan.mjs" project="words" target="js"}
export function scan(line, visit) {
    let count = 0;
    for (const word of line.split(" ")) {
        if (word === "") { continue; }
        visit(word);
        count++;
    }
    return count;
}
```

For Mojo, put these two files in `src`. The first marks the folder as a Mojo package.

```mojo {file="src/__init__.mojo" project="words" target="mojo"}
# Native files of the application.
```

```mojo {file="src/scan.mojo" project="words" target="mojo"}
from tsonic_runtime.callback import Callback
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop

trait Visit(Callback):
    def invoke(self, mut loop: Loop, word: String) raises Failure:
        ...

def scan[F: Visit, //](
    mut loop: Loop, line: String, visit: F
) raises -> Int32:
    var count: Int32 = 0
    for word in line.split(" "):
        if word.byte_length() > 0:
            try:
                visit.invoke(loop, String(word))
            except failure:
                raise Error(failure.text)
            count += 1
    return count
```

JavaScript loads the module when the program starts. Mojo compiles its native files with the application. Loading must have no observable side effect. A failure while loading it happens before `main`. Keep program work inside functions so that a Tsonic caller can [catch a failure](../errors/throwing.md).

In Mojo, `Visit` describes how to call the borrowed function. Pass the current loop to `invoke`. The callback reports a `Failure`, so the native function passes its text back as a Mojo `Error`.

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
        if (word === "") {
            throw new Error("Empty word");
        }
    });
}

function validate(line: string): string {
    try {
        scan(line, (word: string): void => {
            if (word === "stop") {
                throw new Error("Interrupted");
            }
        });
        return "Accepted";
    } catch (error) {
        return error.message;
    }
}

export function main(): void {
    if (countWords("one  two three") !== 3) {
        throw new Error("Count");
    }
    if (validate("go now") !== "Accepted") {
        throw new Error("Valid line");
    }
    if (validate("go stop") !== "Interrupted") {
        throw new Error("Stop");
    }
}
```

```json {file="tsonic.json" project="words"}
{ "main": "src/main.ts", "targets": ["js", "mojo"] }
```

```sh {project="words"}
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="words" target="js"}
node out/js/start.mjs
```

For Mojo, compile the generated source and run the executable.

```sh {project="words" target="mojo"}
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

A borrowed slice is available only during the call. Check [JavaScript representations](../javascript/limits.md#use-the-javascript-representation) and [Mojo conventions](../mojo/libraries.md#supply-the-implementation) before passing a mutable input. Keep maps and other internal values opaque.

## Read some bytes

A byte slice lets the native function read just the requested region. Both loops count line breaks without keeping the array. Mojo uses a read-only span of bytes.

```ts {file="lines.ts" project="bytes"}
export declare function countBreaks(bytes: Slice<uint8>): uint32;

export function main(): void {
    const data: uint8[] = [65, 10, 66, 10];
    if (countBreaks(data.slice(0)) !== 2) {
        throw new Error("Lines");
    }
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

```js {file="src/lines.mjs" project="bytes" target="js"}
export function countBreaks(bytes) {
    let lines = 0;
    for (const byte of bytes) {
        if (byte === 10) {
            lines++;
        }
    }
    return lines;
}
```

For Mojo, put these two files in `src`. The first marks the folder as a Mojo package.

```mojo {file="src/__init__.mojo" project="bytes" target="mojo"}
# Native files of the application.
```

```mojo {file="src/lines.mojo" project="bytes" target="mojo"}
def countBreaks(data: Span[UInt8, _]) -> UInt32:
    var lines: UInt32 = 0
    for byte in data:
        if byte == 10:
            lines += 1
    return lines
```

```json {file="tsonic.json" project="bytes"}
{ "main": "src/lines.ts", "targets": ["js", "mojo"] }
```

```sh {project="bytes"}
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="bytes" target="js"}
node out/js/start.mjs
```

For Mojo, compile the generated source and run the executable.

```sh {project="bytes" target="mojo"}
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

Keep the native file in its original location when running the JavaScript output or compiling the generated Mojo. The native executable includes the compiled code. A [package setting](settings.md) can move native files into target folders. The rules file stays beside the declaration.
