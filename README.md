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
npm install @tsonic/common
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

The frontend reads a program, checks it and gives the result to a target. It is written in Tsonic. The shared compiler, targets, libraries and command are built from one checkout. See the [source tree and allowed dependencies](docs/architecture/structure.md).

| Component | Contents |
| --- | --- |
| [JavaScript](compilers/js/), [Mojo](compilers/mojo/), [C#](compilers/csharp/) and [Rust](compilers/rust/) | target compilers |
| [`libs`](libs/README.md) | The common library, the `node:` and `js:` modules, the platform bindings, JSON, GPU, memory, pointers and SIMD |
| [`tsumo`](https://github.com/tsoniclang/tsumo) | a generator for websites, written in Tsonic |
| [`tsonic.org`](https://github.com/tsoniclang/tsonic.org) | the website |
| [`tools`](tools/) | checked-program reader, design, build and release tools |
| [`tests`](tests/TESTING.md) | whole programs, handbook examples and release checks across the targets |

## Source folders

| Folder | Contents |
| --- | --- |
| [`docs/handbook`](docs/handbook/README.md) | the handbook |
| [`docs/guide`](docs/guide/) | working on the compiler and calling it from a program |
| [`docs/language`](docs/language/README.md) | the language rules and [compiler design](compilers/shared/design/HLD.md) |
| [`compilers/shared/src`](compilers/shared/src/) | the source of the shared compiler |
| [`cli/command/src`](cli/command/src/) | the command line of every target |
| [`cli/launcher`](cli/launcher/README.md) | the npm package `tsonic`, which starts the command of a target |
| [`compilers/shared/bootstrap`](compilers/shared/bootstrap/) | the compiler that builds the first version of this one |
| [`compilers/shared/test`](compilers/shared/test/) | the tests of the shared compiler |

## Build and test

The following bootstrap procedure uses Linux x64 and Node 26.13.1. It downloads a published compiler from npm and checks its digest.

```sh
npm ci
npm ci --prefix compilers/shared --ignore-scripts
npm test
```

The root install activates the pre-push check. Run `npm run format` at the root to add braces and format source files. `npm run format:check` checks the same files without writing. The [formatting rules](docs/architecture/structure.md#source-formatting) describe which files keep their original text.

[Rebuilding](docs/guide/rebuild.md) explains the build without a network and the comparison of the generations.

To run the handbook examples as tests, build the target and its libraries in this checkout. Run each command from the repository root. Use `--target=csharp` or `--target=rust` for the other two. A path at the end selects one chapter or one page.

```sh
TSONIC_JS=compilers/js/dist/start.mjs node tests/handbook/handbook.mjs --target=js
TSONIC_MOJO_COMMAND=compilers/mojo/dist/start.mjs node tests/handbook/handbook.mjs --target=mojo
```

[Handbook examples](tests/TESTING.md#handbook-examples) names the variables of each target and describes the check.

## License

See [LICENSE](compilers/shared/LICENSE.md).
