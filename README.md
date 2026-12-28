# Tsonic for JavaScript

This backend compiles [Tsonic](https://github.com/tsoniclang/tsonic) programs to ES modules for Node.
Use Node 26 from 26.13.1 on Linux x64 with glibc 2.38 or later, or on macOS 13.5 or later on Apple silicon.
The [launcher](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md)
starts the native JavaScript compiler. Node runs the emitted modules.

JavaScript is one of the [four targets in Tsonic 0.3.0](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use).
It implements CPU vectors one element at a time, checks GPU kernels and
reports no devices. Raw pointers and allocators are unavailable.
Synchronous scope bodies and condition notifications work locally. A reached
dedicated start, join, pooled job, scoped launch or condition wait reports
`JS_PROVIDER`. See [the JavaScript thread contract](docs/design/lld/05-tasks-and-threads.md#checked-transfer-and-thread-providers).

For Tsonic declarations backed by a native implementation, put
[`attr(native({...}))`](docs/handbook/javascript-imports.md#declaring-a-native-operation-in-tsonic)
on the declaration. The provider supplies the implementation.

## Install and run a program

In an empty project folder, install the launcher and backend and create the starter program.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/javascript
npx tsonic new js
```

First check the program and generate the JavaScript files.

```sh
npx tsonic check
npx tsonic build
```

Then run the command printed by the build.

```sh
node out/js/start.mjs
```

For `js:` and `node:` imports, install `@tsonic/globals-js` and `@tsonic/node-js` with npm.
The [JavaScript handbook](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/javascript/build.md)
covers applications, libraries and workers.

## Build and test

Place matching checkouts of [tsonic](https://github.com/tsoniclang/tsonic) and
[libs](https://github.com/tsoniclang/libs) beside this repository.
The tests use a C compiler named `cc`.

```sh
(cd ../tsonic && npm ci --ignore-scripts && npm run build)
(cd ../libs/node-js && npm ci --ignore-scripts)
npm ci --ignore-scripts
npm run build
npm test
```

See [rebuilding](docs/rebuild.md) for the self-build comparison and the
[release design](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#release-archives)
for the npm archive checks.

## License

See [LICENSE](LICENSE).
