# Tsonic Mojo target

Compile a [Tsonic](https://github.com/tsoniclang/tsonic) program to a native
executable with Mojo. The resulting program runs without Node.js.

Mojo is one of the [four targets in Tsonic 0.3.0](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use). It supports
raw pointers, CPU vectors and unfilled storage. [GPU execution](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/gpu/first.md)
requires compatible hardware on Linux. See [Mojo target limits](docs/limits.md) for process storage.

On Mojo, `spawn` from `common:threads` starts a dedicated thread.
Its handle transfers the result or failure to one caller of `join`.
Use `pooled` to return a Task from a job on the executor pool.
See the [thread example](https://github.com/tsoniclang/tsonic/blob/main/libs/common/README.md#running-work-on-another-thread)
and [Mojo's execution rules](design/hld/05-tasks-and-threads.md#13-thread-jobs-and-background-owners).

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
npm install @tsonic/common
npx tsonic new mojo
```

First check the program in `src/main.ts` and generate the Mojo files.

```sh
pixi run npx tsonic check
pixi run npx tsonic build
```

Then run the printed Mojo command inside Pixi and start the executable.

```sh
pixi run mojo build --num-threads 1 -I out/mojo out/mojo/start.mojo -o app
./app
```

The starter program exits without printing anything. The
[Mojo handbook](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/mojo/build.md)
explains where Tsonic writes the files and how to distribute a program.
Install Tsonic libraries with npm. Pixi supplies Mojo.

## Requirements

Use Node 26.13.1 and Mojo 1.3.0. Make `mojo` available on
`PATH` or set `TSONIC_MOJO` to its path.

## Build and test

Run these commands from `compilers/mojo` in the Tsonic checkout.

```sh
(cd ../shared && npm ci --ignore-scripts && npm run build)
(cd ../../libs/modules/node/js && npm ci --ignore-scripts)
(cd ../js && npm ci --ignore-scripts && npm run build)
npm ci --ignore-scripts
npm run build
npm test
```

The native command and test builds use `--num-threads 1`. With Mojo
1.3.0 on Linux x64, a complete compiler build without optimization took
23 min 48 s (22.54 GiB peak RSS, 99% CPU). An earlier four-thread build
ran for more than 90 min. The one-thread run took under 27% of that
time. The runs alone do not isolate the cause. Compare thread counts on
identical source and settings with every new Mojo release.

See the [command design](design/hld/07-command.md#release-archives)
for the native build and npm archive checks.
