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

Install the command in a project with a `package.json`. Use Node 26 from 26.13.1 on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon.

```sh
npm install --save-dev tsonic
```

[Install a backend](docs/handbook/start/install.md) for each target in `tsonic.json`. npm selects the binary for your build host.
The `tsonic` script starts the selected native compiler. The 0.3.0 release includes
the JavaScript, Mojo, C# and Rust compilers and their libraries for both hosts.

| Target | Key | Development dependency | Run the output |
| --- | --- | --- | --- |
| [JavaScript](docs/handbook/javascript/build.md) | `js` | `@tsonic/javascript` | Node |
| [Mojo](docs/handbook/mojo/build.md) | `mojo` | `@tsonic/mojo` | Compile with Mojo |
| [C#](docs/handbook/csharp/build.md) | `csharp` | `@tsonic/csharp` | Build or publish with the .NET SDK |
| [Rust](docs/handbook/rust/build.md) | `rust` | `@tsonic/rust` | Build with Cargo |

For example, create a program for Node.

```sh
npm install --save-dev @tsonic/javascript
npx tsonic new js
npx tsonic check
npx tsonic build
node out/js/start.mjs
```

The [project settings](docs/handbook/modules/settings.md) select the targets and their order. Each backend reads [libraries for its platform](docs/handbook/modules/packages.md). For example, JavaScript programs can [import installed npm packages](docs/handbook/javascript/libraries.md). An imported declaration with no Tsonic form gives `LINK10`. A small native file can expose the part the program needs.

All four targets support unfilled storage and CPU vectors. Mojo, C# and Rust also support raw pointers and allocators. [GPU programs](docs/handbook/gpu/first.md) run on Mojo with compatible Linux hardware. JavaScript checks the kernels and reports no devices. C# and Rust reject GPU imports. See the [feature table](docs/handbook/reference/targets.md#which-features-can-i-use).

## Tasks and sequences

Await a task whose work must finish. See [task ownership](docs/handbook/concurrency/tasks.md) and [platform differences](docs/handbook/reference/targets.md#tasks-and-async-sequences).

## This repository

The frontend reads a program, checks it and gives the result to a target. It is written in Tsonic. Targets and libraries are in repositories of their own.

| Repository | Contents |
| --- | --- |
| [`tsonic-js`](https://github.com/tsoniclang/tsonic-js), [`tsonic-mojo`](https://github.com/tsoniclang/tsonic-mojo), [`tsonic-csharp`](https://github.com/tsoniclang/tsonic-csharp) and [`tsonic-rust`](https://github.com/tsoniclang/tsonic-rust) | target compilers |
| [`node-js`](https://github.com/tsoniclang/node-js), [`node-mojo`](https://github.com/tsoniclang/node-mojo), [`node-csharp`](https://github.com/tsoniclang/node-csharp) and [`node-rust`](https://github.com/tsoniclang/node-rust) | declared Node modules, including `node:fs` |
| [`globals-js`](https://github.com/tsoniclang/globals-js), [`globals-mojo`](https://github.com/tsoniclang/globals-mojo), [`globals-csharp`](https://github.com/tsoniclang/globals-csharp) and [`globals-rust`](https://github.com/tsoniclang/globals-rust) | globals, Web APIs and internationalization |
| [`libs`](https://github.com/tsoniclang/libs) | Tsonic libraries, including typed JSON and GPU operations |
| [`tsumo`](https://github.com/tsoniclang/tsumo) | a generator for websites, written in Tsonic |
| [`tsonic.org`](https://github.com/tsoniclang/tsonic.org) | the website |
| [`tools`](https://github.com/tsoniclang/tools) | scripts to clone and clean all repositories |

## Source folders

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

The following bootstrap procedure uses Linux x64 and Node 26.13.1. It downloads a published compiler from npm and checks its digest.

```sh
npm ci --ignore-scripts
npm test
```

[Rebuilding](docs/guide/rebuild.md) explains the build without a network and the comparison of the generations.

To run the JavaScript and Mojo handbook examples as tests, build both targets in sibling checkouts. Put the matching libraries and `libs/json` alongside them. Run each command from this folder.

```sh
TSONIC_JS=../tsonic-js/dist/start.mjs node scripts/handbook.mjs --target=js
TSONIC_MOJO="$(command -v mojo)" node scripts/handbook.mjs --target=mojo
```

## License

See [LICENSE](spec/LICENSE.md).
