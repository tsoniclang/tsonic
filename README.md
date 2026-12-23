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

```sh
npm install --save-dev @tsonic/javascript
npx tsonic-js new
npx tsonic-js build
```

The chapter [Installing and running](docs/handbook/install.md) continues from here.

## This repository

This is the frontend: it reads a program, checks it and gives the result to a target. It is written in Tsonic. Targets are in repositories of their own.

| Target | Repository | State |
| --- | --- | --- |
| JavaScript for Node | [`tsonic-js`](https://github.com/tsoniclang/tsonic-js) | works |
| .NET | [`tsonic-cil`](https://github.com/tsoniclang/tsonic-cil) | being written |
| Mojo | [`tsonic-mojo`](https://github.com/tsoniclang/tsonic-mojo) | being written |

| Folder | Contents |
| --- | --- |
| [`docs/handbook`](docs/handbook/README.md) | the handbook |
| [`docs/guide`](docs/README.md) | working on the compiler and calling it from a program |
| [`spec/current`](spec/current/README.md) | the specification and its decisions |
| [`src`](src/) | the source |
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
node scripts/handbook.mjs
```

## License

See [LICENSE](spec/LICENSE.md).
