# Tsonic

Tsonic is a programming language with the syntax of TypeScript. It has fixed-width numbers, ownership, destructors, higher-kinded types and code that runs in the compiler. The [handbook](docs/handbook/README.md) describes the language and what it leaves out.

```ts
class Pixel {
    red: int32;
    constructor(red: int32) { this.red = red; }
}

function brighten(channel: mut<int32>, by: int32): void {
    channel += by;
}

export function example(): int32 {
    let pixel = new Pixel(41);
    brighten(pixel.red, 1);
    return pixel.red;         // 42
}
```

## Use the compiler

Choose the target and install its compiler.

| Target | Command | Supported environment |
| --- | --- | --- |
| [JavaScript](https://github.com/tsoniclang/tsonic-js) | `tsonic-js` from `@tsonic/javascript` | Node 26 from 26.13.1 |
| [Mojo](https://github.com/tsoniclang/tsonic-mojo) | `pixi run tsonic-mojo` | Linux x64 with glibc 2.38 or later and Mojo 1.3.0 |

Both targets provide `node:` modules, `js:globals`, `js:intl` and [typed JSON](https://github.com/tsoniclang/libs/tree/main/json). The import names stay the same. [Install the packages for your target](docs/handbook/start/install.md). The Mojo compiler generates source that Mojo compiles into a native executable. Running that executable does not require Node.

### JavaScript

JavaScript programs can [import installed npm packages](docs/handbook/modules/packages.md) directly. The compiler reads their types. Using a declaration that has no form in Tsonic gives `LINK10` with the reason. A small native file can wrap it. There is no guarantee about a particular package or what it does when loaded or called. The prefix `node:` always selects a Tsonic library, normally `@tsonic/node-js`.

```sh
npm install --save-dev @tsonic/javascript
npx tsonic-js new
npx tsonic-js build
```

Run the output with `node out/js/start.mjs`.

## Tasks and sequences

Await a task whose work must finish. JavaScript uses native promises and async generators. Mojo can close a suspended task immediately. See [task ownership](docs/handbook/concurrency/tasks.md) and [platform differences](docs/handbook/reference/targets.md#tasks-and-async-sequences).

## This repository

The frontend reads a program, checks it and gives the result to a target. It is written in Tsonic. Targets and libraries are in repositories of their own.

| Repository | Contents |
| --- | --- |
| [`tsonic-js`](https://github.com/tsoniclang/tsonic-js) and [`tsonic-mojo`](https://github.com/tsoniclang/tsonic-mojo) | target compilers |
| [`node-js`](https://github.com/tsoniclang/node-js) and [`node-mojo`](https://github.com/tsoniclang/node-mojo) | declared Node modules, including `node:fs` |
| [`globals-js`](https://github.com/tsoniclang/globals-js) and [`globals-mojo`](https://github.com/tsoniclang/globals-mojo) | globals, Web APIs and internationalization |
| [`libs`](https://github.com/tsoniclang/libs) | libraries written in Tsonic for both targets |
| [`tsumo`](https://github.com/tsoniclang/tsumo) | a generator for websites, written in Tsonic |
| [`tsonic.org`](https://github.com/tsoniclang/tsonic.org) | the website |
| [`tools`](https://github.com/tsoniclang/tools) | scripts to clone and clean all repositories |

The JavaScript examples use `@tsonic/javascript` 0.3.0. Targets for C# and Rust are at the design stage.

This repository has these folders:

| Folder | Contents |
| --- | --- |
| [`docs/handbook`](docs/handbook/README.md) | the handbook |
| [`docs/guide`](docs/README.md) | working on the compiler and calling it from a program |
| [`spec/current`](spec/current/README.md) | the specification and its decisions |
| [`src`](src/) | the source |
| [`command`](command/) | the command line of every target |
| [`launcher`](launcher/README.md) | the npm package `tsonic`, which starts the command of a target |
| [`bootstrap`](bootstrap/) | the compiler that builds the first version of this one |
| [`test`](test/) | the tests |

## Build and test

The build needs Linux x64 and Node 26.13.1. It downloads a published compiler from npm and checks its digest.

```sh
npm ci --ignore-scripts
npm test
```

[Rebuilding](docs/guide/rebuild.md) explains the build without a network and the comparison of the generations.

The handbook examples run as tests. With the targets built in sibling checkouts, put the matching libraries and `libs/json` alongside them. Run each command from this folder.

```sh
TSONIC_JS=../tsonic-js/dist/start.mjs node scripts/handbook.mjs --target=js
TSONIC_MOJO="$(command -v mojo)" node scripts/handbook.mjs --target=mojo
```

## License

See [LICENSE](spec/LICENSE.md).
