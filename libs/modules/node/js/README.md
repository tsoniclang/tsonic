# @tsonic/node-js

Use `js:url` for URL values and `node:url` for file and HTTP conversions. Import the matching globals package for direct `js:` imports. Use `js:timers` for callbacks and `node:timers/promises` for waits.

Use Node 26.13.1 or later in the 26 series on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon. Keep optional dependencies enabled so npm can select the native compiler. [Set up the project](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md).

`npm install @tsonic/node-js`

This package provides the `node:` modules for [Tsonic](https://github.com/tsoniclang/tsonic) programs that run on Node.js.

Keep the `node:path` import when switching targets. Install the
[matching package for JavaScript, Mojo, C# or Rust](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/modules/packages.md#match-the-import-to-the-package)
for Tsonic 0.3.0.

## Read a file

Install the compiler and the library in your Tsonic project.

```sh
npm install --save-dev tsonic @tsonic/javascript
npm install @tsonic/node-js
```

Save this program as `src/main.ts`. It writes the contents of the first file named on the command line to standard output.

```ts
import { readFileSync } from "node:fs";
import { argv, stdout } from "node:process";

export function main(): void {
    const args = argv();
    if (args.len() > 2) {
        stdout().write(readFileSync(args[2], "utf8"));
    }
}
```

Build the project and pass it a file to read.

```sh
npx tsonic build js
node out/js/start.mjs package.json
```

## Choose an import

An import such as `"node:fs"` uses the installed Tsonic library. If the package is missing, the compiler reports `LINK07`. Installing Node type declarations alone does not supply a `node:` module.

On the JavaScript target, a bare import such as `"fs"` selects Node's own module. The JavaScript target reads its TypeScript declarations. Its signatures can differ from the Tsonic library's signatures. Both forms can appear in one project.

## Available modules

The scope pages list the implemented declarations, including their argument types and ownership requirements. Some Node APIs have no Tsonic wrapper.

| Area | Module names after `node:` |
| --- | --- |
| Files and paths | `fs`, `fs/promises`, `path`, `path/posix`, `path/win32` |
| Buffers and streams | `buffer`, `string_decoder`, `stream`, `stream/consumers` |
| Terminal input and output | `console`, `readline`, `tty` |
| Events and timing | `events`, `timers/promises`, `perf_hooks` |
| Processes and workers | `os`, `process`, `child_process`, `worker_threads` |
| Networking | `dns`, `net`, `dgram`, `http`, `http2` |
| Data and utilities | `assert`, `crypto`, `querystring`, `url`, `util`, `zlib` |

See the [main scope](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md), [host modules](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/host.md), [input and output](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/io.md) and [networking](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope/net.md). The [design](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/design/HLD.md) explains how the library maps these APIs to the host platform.
