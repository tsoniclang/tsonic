---
title: "Modules of the libraries"
description: "Find a module by the job it does. These tables link to the names, arguments and return types in each package."
spec: ["LANGUAGE.md", "RESOURCES.md"]
---

## Choose a Node module

[Install the Node package for your target](../modules/packages.md#match-the-import-to-the-package).
Keep the same `node:` import on each target. The package is Tsonic
source, so the platform project needs no entry for it. The links below
give the public signatures.

| Module | Use |
| --- | --- |
| [`node:assert`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodeassert) | Check values and failures |
| [`node:buffer`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodebuffer) | Convert binary data and text |
| [`node:child_process`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/host.md#nodechild_process) | Run another program |
| [`node:console`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/host.md#nodeconsole) | Write messages and time operations |
| [`node:crypto`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/io.md#nodecrypto) | Hash data, compute an HMAC, derive a key or get random bytes |
| [`node:dgram`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/net.md#nodedgram) | Send and receive UDP packets |
| [`node:dns`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/net.md#nodedns) | Look up addresses and DNS records |
| [`node:events`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodeevents) | Send events to listeners |
| [`node:fs`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/io.md#nodefs) | Work with files and folders |
| [`node:fs/promises`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/io.md#nodefspromises) | Wait for file operations |
| [`node:http`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/net.md#nodehttp) | Serve or request web pages |
| [`node:http2`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/net.md#nodehttp2) | Exchange HTTP/2 requests |
| [`node:net`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/net.md#nodenet) | Connect TCP or local sockets |
| [`node:os`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodeos) | Read system information |
| [`node:path`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodepath) | Assemble and split file paths |
| [`node:path/posix`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodepathposix) | Use POSIX file names |
| [`node:path/win32`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodepathwin32) | Use Windows file names |
| [`node:perf_hooks`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/host.md#nodeperf_hooks) | Measure elapsed work |
| [`node:process`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodeprocess) | Read arguments, environment and streams |
| [`node:querystring`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodequerystring) | Read and write query parameters |
| [`node:readline`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/io.md#nodereadline) | Read input one line at a time |
| [`node:stream`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodestream) | Process a flow of data |
| [`node:stream/consumers`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodestreamconsumers) | Collect a stream as bytes or text |
| [`node:string_decoder`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodestring_decoder) | Decode text across byte boundaries |
| [`node:timers/promises`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodetimerspromises) | Wait for a delay |
| [`node:tty`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/io.md#nodetty) | Work with a terminal |
| [`node:url`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/host.md#nodeurl) | Parse URLs and convert file paths |
| [`node:util`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/host.md#nodeutil) | Format values and inspect objects |
| [`node:worker_threads`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/host.md#nodeworker_threads) | Run Node workers and exchange messages |
| [`node:zlib`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md#nodezlib) | Compress and decompress bytes |

These modules of Node are not available. An import gives `LINK07`.

| Left out | Use |
| --- | --- |
| `node:https`, `node:tls` | Put a reverse proxy that handles TLS in front of a `node:http` server. |
| Encryption, signatures and key pairs of `node:crypto` | A [native file](../modules/native-files.md) that calls the library of the platform |
| `node:assert/strict`, `node:dns/promises`, `node:readline/promises`, `node:stream/promises` | The module without the suffix, which has the [functions that return a task](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md) |
| `node:timers` | [`js:timers`](globals.md#run-a-timer) for callbacks and `node:timers/promises` for waiting |

With `node:readline`, call `pause()` to stop reading on JavaScript. On Mojo, dropping the iterator also pauses the reader.

For `node:util` on Mojo, `%d`, `%i` and `%f` parse trimmed text with `parseFloat64`, give NaN on failure and discard the fraction for `%i`.

On Mojo, use either `js:performance` or `node:perf_hooks` throughout the program. Both clocks start at program startup, but marks from one library are invisible to the other.

## Choose a JavaScript module

For `js:` imports, install the [globals package for the target](../modules/packages.md#match-the-import-to-the-package).
Each name has one module. See [examples](globals.md) of numbers, dates, URLs
and timers.
The [JSON package](json.md) stands on its own.

| Module | Use |
| --- | --- |
| [`js:abort`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#abortts) | Signal cancellation |
| [`js:base64`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#base64ts) | Convert binary strings to and from Base64 |
| [`js:console`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#consolets) | Print, count and group messages |
| [`js:crypto`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope/web.md#cryptots) | Hash data with `crypto.subtle()` |
| [`js:date`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#datets) | Read and format dates |
| [`js:events`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#eventsts) | Send events to an event target |
| [`js:fetch`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope/web.md#fetchts) | Send requests and read replies |
| [`js:math`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#mathts) | Calculate, round and compare numbers |
| [`js:number`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#numberts) | Read and check numbers |
| [`js:performance`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#performancets) | Mark and measure times |
| [`js:streams`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope/web.md#streamsts) | Read, write and transform web streams |
| [`js:text`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#textts) | Encode and decode strings |
| [`js:timers`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#timersts) | Schedule callbacks |
| [`js:uri`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#urits) | Encode and decode URI text |
| [`js:url`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#urlts) | Parse and edit web addresses |
| [`js:websocket`](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md#websocketts) | Exchange messages over a WebSocket |

## Choose a common module

`@tsonic/common` is written once in Tsonic and compiled for every target.
Install it with `npm install @tsonic/common`. The names of `common:prelude` need
no import after you [turn on the library](../start/install.md#turn-on-the-common-library).
Import the others from their module.

| Module | Use |
| --- | --- |
| `common:prelude` | [Text](../basics/string-operations.md), [maps](../collections/maps.md), [sets](../collections/sets.md), [patterns](../basics/regular-expressions.md) and `Index` |
| `common:collections`, `common:text`, `common:pattern`, `common:index` | Import single names of `common:prelude` in a package that does not use it |
| `common:checked` | [Report integer overflow](../basics/arithmetic.md#stop-on-overflow) |
| `common:ownership` | [Replace a value](../ownership/replace.md) and keep the old one |
| `common:rc`, `common:arc` | [Share ownership](../concurrency/shared.md) on one thread or between threads |
| `common:cell` | [Change a value through a shared handle](../collections/blocks.md) |
| `common:atomic` | [Read or write one value](../concurrency/atomic.md) in a single step |
| `common:mutex` | [Lock a value](../concurrency/locks.md) and wait for a change |
| `common:threads` | [Start threads](../concurrency/threads.md), [send values through a channel](../concurrency/channels.md) and keep one value for a process or thread |
| `common:simd` | [Vectors of numbers](../collections/simd.md), the module behind `@tsonic/simd` |
| `common:memory` | [Lists and arrays without initial values](../collections/unfilled.md) |
| `common:pointers` | Raw addresses and allocators, not on JavaScript. See the page of the target, such as [C#](../csharp/pointers.md) |
| `common:compression` | Compress and decompress bytes with Gzip, Deflate, Brotli or Zstandard |
| `common:ast` | [Describe types](../compile-time/ast.md) and [expressions](../compile-time/expressions.md) during compilation |
| `common:interop` | Keep a [value of unknown type](../modules/unknown.md) |

The package has more modules, for example `common:url/parser`. The `js:` and
`node:` packages are written with them. You can import them too, but this
handbook does not describe them. Their names can change with a new version.

```ts {file="stock.ts" call="left()" gives="[7, 12]"}
import { replace } from "common:ownership";

export function left(): int32[] {
    let boxes: int32 = 12;
    const before = replace(boxes, 7);
    return [boxes, before];
}
```

## Call a function to read a property

Some Node and browser properties become function calls. `stdout()` gives a stream, `environment().get("SHOP")` reads an environment variable and `url.href()` gives the complete address. A missing variable gives `null`.

```ts {file="link.ts" prints="https://example.org/shop\n"}
import { environment, stdout } from "node:process";
import { URL } from "js:url";

export function main(): void {
    environment().unset("SHOP");
    const path = environment().get("SHOP") ?? "/shop";
    const url = new URL(path, "https://example.org");
    stdout().write(url.href() + "\n");
}
```

## Set options on a class

Create the options object, then change the fields you need. The following program removes only its own new folder. The asynchronous operation returns a [task](../concurrency/async.md).

```ts {file="folder.ts" prints="Removed\n"}
import { RmOptions } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const folder = await mkdtemp("job-");
    let options = new RmOptions();
    options.recursive = true;
    await rm(folder, options);
    stdout().write("Removed\n");
}
```

## Check the import name

A [missing module](../modules/packages.md) gives `LINK07`. A module that exists can still lack a requested name. The compiler reports that at the import. For example, the operation below belongs to `node:os`.

```ts {file="computer.ts" refused="LINK03"}
import { availableParallelism } from "node:path";

export function workers(): boolean {
    return availableParallelism() > 1;
}
```

```errors
import { availableParallelism } from "node:path";
         ^ LINK03 "availableParallelism" The selected module does not export this name.
```

Calling `availableParallelism` from `node:os` suggests how many tasks could run in parallel. Consider that number and the work available when choosing a worker count.

```ts {file="computer.ts" call="hasWorker()" gives="true"}
import { availableParallelism } from "node:os";

export function hasWorker(): boolean {
    return availableParallelism() >= 1;
}
```

## Compare two file contents

A hash represents data by a fixed-size string. Two different hashes tell you the contents differ. This example spots an extra line break.

```ts {file="changed.ts" call="changed()" gives="true"}
import { hash } from "node:crypto";

export function changed(): boolean {
    return hash("sha256", "Order 17") !== hash("sha256", "Order 17\n");
}
```

## Compress a group of bytes

`gzipSync` and `gunzipSync` give lists of bytes. The decoded list has the original contents, even when the input includes zero bytes.

```ts {file="pack.ts" call="lastByte()" gives="255"}
import { gzipSync, gunzipSync } from "node:zlib";

export function lastByte(): uint8 {
    const bytes: uint8[] = [1, 0, 255];
    const packed = gzipSync(bytes);
    const restored = gunzipSync(packed);
    return restored[2];
}
```

## Run a second program

`execFile` takes the executable and a list of arguments. Here a child process runs the program `/usr/bin/printf` and writes the amount followed by a line feed. The parent reads its output after it ends. A nonzero exit status is a result the parent needs to check.

```ts {file="child.ts" prints="250\n"}
import { execFile } from "node:child_process";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const child = await execFile("/usr/bin/printf", ["%s\n", "250"]);
    if ((child.exitCode ?? -1) !== 0) {
        throw new Error(child.stderr);
    }
    stdout().write(child.stdout);
}
```

## Hand a message port to a worker

Use `node:worker_threads` on JavaScript, Mojo, C# and Rust. To hand
one end of a `MessageChannel` to a worker, call
`worker.postMessage(message, channel.port2)` and keep `channel.port1`
for replies. After the transfer, use the port received by the worker.
The sender’s old handle for `port2` is closed.

The transfer preserves queued messages, attached ports and writes
already in progress, in order. A message already being delivered stays
with the current listener. On macOS, the native providers hold the
transferred descriptors until the receiver takes them and closes the
receipt pipe writer. If delivery matters, wait for a reply before
letting the sending process exit. The system can reclaim a port still
in transit when the sender exits.

## Apple silicon

For [Mojo on macOS](../mojo/build.md), the same `node:` imports use the following host services. JavaScript uses the installed Node runtime.

For C# and Rust, use the [C# provider setup](../csharp/libraries.md)
or the [Rust provider setup](../rust/libraries.md). Install native
dependencies for the same architecture as the application.

| Module | What changes on the Mac |
| --- | --- |
| `node:os` | Platform and architecture are `darwin` and `arm64`. Use the signal and error constants by name. CPU speed is zero when unavailable. |
| `node:process` | There are no Linux cgroup limits. Constrained memory returns zero and available memory comes from the host. A mask query temporarily changes the process mask, so avoid it during concurrent file creation. |
| `node:fs` | Folder watches use FSEvents and can combine changes. File watches use kqueue. After a watcher overflow, rescan and start a new watch. |
