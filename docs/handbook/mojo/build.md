---
title: "Install and build"
description: "Generate Mojo sources, compile them with Modular’s tools and run the native executable."
spec: ["LANGUAGE.md", "../../cli/command/design/21-command.md", "../../compilers/shared/design/HLD.md"]
---

## Setup

Install [Mojo](https://mojolang.org/install/) in your development environment. The backend checks the installed version of Mojo. Use the version required by that backend in the environment where you run both compilers.

Use Linux x64 with glibc 2.38 or later, or [macOS on Apple silicon](../start/install.md). On the Mac install the Xcode Command Line Tools with `xcode-select --install` if missing. Use native arm64 Pixi and include `osx-arm64` in the workspace platforms. Resolve the environment on that platform and run the commands below there. For Tsonic 0.3.0 use Mojo 1.3.0. Keep the [native dependencies](libraries.md) of the imported libraries in that environment. The npm backend does not include the Mojo compiler.

The native deployment minimum is macOS 11. A later SDK or dependency can raise the minimum for your executable. See [Node module differences](../libraries/modules.md#apple-silicon). GPU execution is unavailable on macOS.

Check [Modular’s system requirements](https://mojolang.org/docs/requirements/) for the processor, operating system and developer tools.

### 1. Platform

Use [pixi init](https://pixi.sh/latest/reference/cli/pixi/init/) in an empty folder. In an existing Pixi workspace keep its manifest and add Mojo if needed.

```sh
pixi init -c https://conda.modular.com/max/ -c conda-forge
pixi add "mojo==1.3.0"
pixi run mojo --version
```

Only GPU programs on Linux need the [additional MAX setup](../gpu/first.md#prepare-the-project).

### 2. Tsonic

Use `npx tsonic help mojo` after installation to print the setup steps and the address of this page.

Skip `npm init` if the project has a `package.json`. Install the libraries for `js:` and `node:` through npm.

`npx tsonic build` writes the target files, prints the next command and stops. Run Mojo yourself. Keep platform options in `pixi.toml`. Tsonic passes no options to the platform tool. To [add a second target](../command-line/new.md#keep-existing-files), keep your existing source and edit `targets`.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/mojo
npm install @tsonic/common @tsonic/globals-native @tsonic/node-native
npx tsonic new mojo
```

The settings also [turn on the common library](../start/install.md#turn-on-the-common-library).

The command writes only `tsonic.json`, `src/main.ts` and `tsconfig.json`. Keep `pixi.lock` with the project. If `MOJO_VERSION` names a different release, use `pixi add` with that exact version of `mojo`.

Use `"targets": ["mojo"]` in `tsonic.json`. The entry for the empty application is `src/main.ts`. The following commands build it in the Pixi environment. The empty application exits silently.

## Build

### 1. Tsonic writes the files

```sh
pixi run npx tsonic check
pixi run npx tsonic build
```

### 2. The platform builds them

```sh
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

The Tsonic build writes `start.mojo`, generated modules, `tsonic_runtime` and `manifest.json`. The next command, printed by the build, names the import directory with `-I` and the executable with `-o`. Run it from the project folder while the [native files](libraries.md) are still there. Running `app` needs no Node installation. Keep any shared libraries used by the program available at run time.

## Distribute the executable

An executable built with Mojo includes or depends on runtime files from Modular. When you distribute it, follow [Modular’s terms](https://www.modular.com/legal/max-license) and include a readable copy of the terms that came with your installed version of Mojo.

## Change the settings

To put the generated files in `build/native`, use these settings. Use that path in both places in the `mojo build` line. The executable can live outside the generated directory.

```json
{
    "main": "src/main.ts",
    "targets": { "mojo": { "output": "build/native" } }
}
```

For a library used by a Mojo caller, [select exported functions](first-library.md). For a library used only by other Tsonic packages, [distribute the source](../modules/writing-libraries.md).
