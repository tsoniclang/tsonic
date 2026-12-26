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

The compiler is the npm package [`@tsonic/javascript`](https://www.npmjs.com/package/@tsonic/javascript). It writes JavaScript modules for Node.

Programs can [import installed npm packages](docs/handbook/modules/packages.md) directly. The compiler reads their types. Using a declaration that has no form in Tsonic gives `LINK10` with the reason. A small native file can wrap it. There is no guarantee about a particular package or what it does when loaded or called. The prefix `node:` always selects a Tsonic library, normally `@tsonic/node-js`.

```sh
npm install --save-dev @tsonic/javascript
npx tsonic-js new
npx tsonic-js build
```

The chapter [Install Tsonic and run a program](docs/handbook/start/install.md) continues from here.

## Tasks and sequences

Await a task whose work must finish. JavaScript uses native promises and async generators. Mojo can close a suspended task immediately. See [task ownership](docs/handbook/concurrency/tasks.md) and [platform differences](docs/handbook/reference/targets.md#tasks-and-async-sequences).

## This repository

This is the frontend: it reads a program, checks it and gives the result to a target. It is written in Tsonic. Targets and libraries are in repositories of their own.

| Repository | Contents |
| --- | --- |
| [`tsonic-js`](https://github.com/tsoniclang/tsonic-js) | the target JavaScript, with the command `tsonic-js` |
| [`node-js`](https://github.com/tsoniclang/node-js) | a library with modules of Node, such as `node:fs` |
| [`globals-js`](https://github.com/tsoniclang/globals-js) | a library with `console`, `Math` and `Date` |
| [`tsumo`](https://github.com/tsoniclang/tsumo) | a generator for websites, written in Tsonic |
| [`tsonic.org`](https://github.com/tsoniclang/tsonic.org) | the website |
| [`tools`](https://github.com/tsoniclang/tools) | scripts to clone and clean all repositories |

These instructions and the handbook cover `@tsonic/javascript` 0.3.0. Version 0.3.0 supports only Node 26, starting with 26.13.1. Node 22 and 24 are no longer supported. The frontend also supplies checked programs to the Mojo backend. Mojo and .NET are not yet available as released targets.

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

The samples of the handbook are tests too. With the JavaScript target built beside this repository:

```sh
TSONIC_JS=../tsonic-js/dist/start.mjs node scripts/handbook.mjs
```

## License

See [LICENSE](spec/LICENSE.md).
