# tsonic-mojo

Compile a [Tsonic](https://github.com/tsoniclang/tsonic) program to a native
executable with Mojo. The resulting program runs without Node.js.

Mojo is one of the [four targets in Tsonic 0.3.0](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use). It supports
raw pointers, CPU vectors and unfilled storage. [GPU execution](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/gpu/first.md)
requires compatible hardware on Linux. See [Mojo target limits](docs/limits.md) for process storage.

On Mojo, `spawn` from `common:threads` starts a dedicated thread.
Its handle transfers the result or failure to one caller of `join`.
Use `pooled` to return a Task from a job on the executor pool.
See the [thread example](https://github.com/tsoniclang/libs/blob/main/common/README.md#running-work-on-another-thread)
and [Mojo's execution rules](docs/design/lld/05-tasks-and-threads.md#13-thread-jobs-and-background-owners).

## Install and run a program

Tsonic 0.3.0 uses npm to install the compiler and Pixi to install
the platform tools and libraries. For Linux x64 with glibc 2.38 or later or macOS 13.5 or later on Apple silicon,
run these commands in an empty project after installing Node 26.13.1 and Pixi.

```sh
pixi init -c https://conda.modular.com/max/ -c conda-forge
pixi add "mojo==1.3.0"
pixi run mojo --version
npm init -y
npm install --save-dev tsonic @tsonic/mojo
npx tsonic new mojo
```

First check the program in `src/main.ts` and generate the Mojo files.

```sh
pixi run npx tsonic check
pixi run npx tsonic build
```

Then run the printed Mojo command inside Pixi and start the executable.

```sh
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

The starter program exits without printing anything. The
[Mojo handbook](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/mojo/build.md)
explains where Tsonic writes the files and how to distribute a program.
Install Tsonic libraries with npm. Pixi supplies the native dependencies.

## Requirements

Place matching checkouts of `tsonic`, `tsonic-js`, `node-js` and `node-mojo` beside this
repository. Use Node 26.13.1 and Mojo 1.3.0. Make `mojo` available on
`PATH` or set `TSONIC_MOJO` to its path.

## Build and test

Run these commands from the repository root.

```sh
(cd ../tsonic && npm ci --ignore-scripts && npm run build)
(cd ../node-js && npm ci --ignore-scripts)
(cd ../tsonic-js && npm ci --ignore-scripts && npm run build)
npm ci --ignore-scripts
npm run build
npm test
```

See the [command design](docs/design/lld/07-command.md#release-archives)
for the native build and npm archive checks.
