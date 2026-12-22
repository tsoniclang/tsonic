# Node ESM

[Compiler guide](../README.md) / Use the JavaScript target

The [JavaScript package](https://github.com/tsoniclang/tsonic-javascript/blob/main/README.md) consumes an accepted program and produces ESM files, export descriptions, required bindings and an optional launcher. Its driver publishes these with a `manifest.json`. Running the generated program does not require a compiler installation.

## Compile from the command line

After the [sibling builds](../examples/README.md#3-emit-a-library), run these commands **from the JavaScript repository**. All example paths below are relative to that directory.

```sh
node dist/driver.js --out out/app --app examples/main.ts examples/tick.ts

node dist/driver.js --diagnostics 50 --out out/audio \
  --library examples/audio.ts --export balance --export amplify \
  --export renderBlock --export sampleAt \
  examples/levels.ts examples/selector.ts examples/ramp.ts
```

| Option | How to use it |
| --- | --- |
| `--worker` | Select the dedicated worker profile. |
| `--diagnostics COUNT` | Positive diagnostic budget. The driver defaults to 200. |
| `--contracts FILE`, `--providers FILE` | Provide external declaration and target binding inventories. [Format](providers.md) |
| `--out DIR` | Required new output directory. The publisher stages files before renaming into place. |
| `--app FILE` | Compile the selected application's `main` and produce a launcher. |
| `--library FILE --export NAME` | Select a concrete callable export. Repeat `--export` for more names, including re-exports. |
| Remaining file paths | Supply every additional source once, under the current directory. |

Put profile, diagnostic and external options before `--out`. Put all exports before the final source list. The driver checks source before reading provider bindings. To supply multiple library roots or custom package mappings, use the frontend and target APIs.

The driver prints a [one-line explanation](https://github.com/tsoniclang/tsonic-javascript/blob/main/cli/messages.js)
for each frontend input and source code. Lines and columns start at one.
In source builds, `SYN11` points at the backslash in an unknown escape and
`SYN12` points at the first token of a split return value.
[Try the corrected examples](language.md#try-both-rules).
Check related sites too. For example, `DROP03` can mean that a drop
body damages its receiver or lets an error escape.

## Read the manifest

```json
{
  "profile": "Node",
  "launcher": null,
  "entries": [
    { "module": "module0.mjs", "name": "tick", "parameters": ["Direct"], "result": "Direct" }
  ],
  "bindings": []
}
```

Use `entry.module` relative to the manifest and call the exported `entry.name`. Read `parameters` and `result` for its physical convention. A library has a null launcher. An application names `start.mjs`. The bindings array lists the providers used by this output. Avoid guessing module numbers or private helper names.

[Manifest-driven caller](../examples/call.mjs) · [Publisher](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/src/publish.ts)

## Passing and returning locations

| Convention | JavaScript caller | Example |
| --- | --- | --- |
| `Direct` parameter | Pass one value. The object itself can supply stable storage for known fields. | `tick(pixel)` |
| `Cell` parameter | Pass a stable one-element array. Read element zero again after the call. | `mix(stereoCell, left, right)` |
| `Location` parameter | Pass two consecutive arguments, the storage base and a field name or index. | `edit(pixel, "red")` for a location-taking export |
| `Direct` result | Use the normal return value. | `const red = tick(pixel)` |
| `Location` result | Append an output array. The function returns the base and writes the selector to slot zero. | `const base = select(...args, keyOut)` |

```js
// For the Cell, Direct, Direct parameters of the Mix example
const stereoCell = [{ left: 0, right: 0 }];
mix(stereoCell, 0.25, 0.5);
console.log(stereoCell[0]); // Expected { left: 0.25, right: 0.5 }
```

```js
// For an export whose manifest specifies a Location result
const keyOut = [];
const base = select(...args, keyOut);
const key = keyOut[0];
base[key] += 1;
```

Use the second pattern only for a writable numeric result with a valid in-range update. Retain the base and respect the loan until its final use. Source `mut` alone cannot tell a JavaScript caller which physical convention was selected.

**Why the selector matters.** In [Levels](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/levels.ts), the private `quieter` helper compares two fields and returns the selected one. The earlier emitted helper writes `"left"` or `"right"` into an output array and returns the original record. `balance` saves that key before writing. Recomputing the comparison during the write could select a different location.

## Representations

- Smaller fixed-width integers use JS numbers with explicit width operations. Signed and unsigned 64-bit integers use BigInt. At an `int64` boundary pass `42n`. Floating operations use the selected precision, including `Math.fround` when binary32 rounding is needed.
- Numeric fixed storage can use typed arrays. Union alternatives that share a JS carrier may need a tag. In [Measurement](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/measurement.ts) the emitted integer and float cases use different tags. Updating the integer payload preserves that distinction.
- A mutable view retains the selected storage. Closures can carry captures. Interfaces use the selected delivery slots. Treat private object shapes, union tags, helper names and dispatch storage as implementation details.
- Keep resource handles opaque. In [Mix](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/mix.ts), initialize a shared cell with `[silence()]`. Each `addTrack` may replace the strong handle. Retain an earlier mix with `snapshot`, read with `samples` and `close` each retained handle and the last current handle once.

### A bound checked once

This earlier output for [Ramp](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/ramp.ts) shows how the static extent and a finite index work together. The renderer allocates `new Float32Array(128)`. The reader turns the unsigned index into a bounded value or absence.

```js
function sampleAt(block, index) {
    let $t0;
    const bounded = ($t0 = index, $t0 < 128 ? $t0 : null);
    if ((bounded === null)) return 0;
    return block[bounded];
}
```

The last line needs no second bounds check. The proof assumes a real `uint32` input and a 128-element block. A JavaScript host must respect those types. The manifest specifies argument passing, without validating arbitrary JavaScript inputs.

## Closures, tasks and sequences

| Value | Consumer protocol |
| --- | --- |
| Function or closure | Invoke directly. When the closure owns cleanup, its owner calls `fn.release()` once after the final invocation. Borrowers leave that responsibility with the owner. Reserve the own property `release` for this operation. |
| Task | The prefix runs at creation. Register one `take(callback)`. A microtask delivers `{ ok, value }` with the result or error. `close()` before delivery cancels pending work and releases an undelivered result. |
| Sequence | Call `next()` to advance. Use `return()` to close an unfinished sequence. |

```js
// Assuming the exports from Series have been loaded
const sequence = range(3);
try {
    console.log(sequence.next().value); // Expected 0
} finally {
    sequence.return();
}
const task = offset(40, 2);
task.take(({ ok, value }) => {
    if (ok) console.log(value); // Expected 42
    else console.error(value);
});
```

Keep task and sequence state on the Node agent that created it. The task protocol is specific to this target. [Series](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/examples/series.ts) · [Task implementation](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/src/deferred.ts)

## Dedicated workers

```sh
node dist/driver.js --worker --out out/account --library examples/account.ts \
  --export open --export pay --export available
```

A worker application starts its own worker. In a library, call lock-acquiring functions from a dedicated worker. Pass the same mutex by structured clone. Hold its owning handle until all users have joined. The owner word and payload share a buffer. On guard release the worker packs the payload back and wakes a waiter. Main-thread acquisition and same-thread reentry fail.

Supported worker mutex payloads are fixed numeric and boolean storage, finite indices, fixed arrays, finite records and closed unions of these components, including absence. Other layouts can produce a target diagnostic. [Worker implementation](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/src/mutex.ts)

The [worker ownership rules](https://github.com/tsoniclang/tsonic-javascript/blob/main/README.md#worker-ownership) also
allow shared handles with transferable payloads, including shared atomic
cells and nested handles. Both agents must load the same build. Posting
an owner transfers its release obligation. Retain first to keep a local
owner. If posting throws, the sender still owns it. A receiver that dies
without releasing leaks the owner.

**Only post documented worker handles.** A successful structured clone
can discard an interface value's methods and cleanup because the method
table lives on its prototype. An interface value must stay local.

## Embed the target

Use `@tsonic/javascript` for checking and emission in one compiler instance.
Create the library input with the [project functions](frontend.md#supply-a-project)
from this same package. Select the name at its zero-based library root.

```js
import * as js from "@tsonic/javascript";

function emitTick(input) {
    const result = js.checkSource(input);
    if (js.outcomeKind(result) !== "Accepted") throw Error(js.outcomeKind(result));
    const program = js.checkedProgram(result);
    const selection = js.compilerSelection(program, 0, "tick");
    const options = js.projectOptions([], [selection], false, []);
    const output = js.emitJavaScript(program, options);
    if (output.diagnostic !== null) {
        const { code, message } = output.diagnostic;
        throw new Error(code + " " + message);
    }
    return output.project;
}
```

For applications use `projectOptions(bindings, [], false, [])`.
For explicit selection use `publicEntry(program, index, rootIndex)` to get
concrete exported entries and pass them in the fourth argument. Set the
third argument to `true` for a worker. Populate bindings from the
[verified provider contracts](providers.md).

The in-memory `project` has `files` with path, text and optional source key, `exports` with the selected entry and calling convention, `bindings` and `launcher`. File publication is a separate host operation. A target diagnostic includes `code`, `message` and optional `node` and `span`.

| Diagnostic | Inspect first |
| --- | --- |
| `JS_ROOT`, `JS_NAME` | Selected root, concrete public entries, re-export spelling and ambiguity |
| `JS_PROVIDER` | Matching declaration, revision, profile, convention and loading evidence |
| `JS_LOCATION` | Whether the required storage and aliasing can be represented |
| `JS_OPERATION` | The checked operation and target-supported representation |
| `JS_LIMIT` | Target limits such as nesting depth |

[Target API](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/src/index.ts) · [Next · External contracts →](providers.md)
