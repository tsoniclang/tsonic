---
title: "Install and build"
description: "Generate Mojo sources, compile them with Modular’s tools and run the native executable."
spec: ["lld/13-modules.md", "lld/21-command.md", "lld/24-native-targets.md"]
---

## Install the tools

Install [Tsonic](../start/install.md) and the backend with npm. Install [Mojo](https://mojolang.org/install/) separately. The backend checks the installed version of Mojo. Use the version required by that backend in the environment where you run both compilers.

Use Linux x64 with glibc or macOS on Apple silicon. Check [Modular’s system requirements](https://mojolang.org/docs/requirements/) for the processor, operating system and developer tools. On macOS use the Apple silicon toolchain.

In a new project, set up [Pixi](https://pixi.sh/) first so the project uses the platform of this computer. The commands below create a Mojo environment, then install the Tsonic tools.

```sh
pixi init -c https://conda.modular.com/max/ -c conda-forge
pixi add mojo
pixi run mojo --version
npm init -y
npm install --save-dev tsonic @tsonic/mojo
npx tsonic new
```

With several backends use `npx tsonic new mojo`. The command preserves your existing `pixi.toml`. Keep `pixi.lock` with the project. If `MOJO_VERSION` names a different release, use `pixi add` with that exact version of `mojo`.

## Generate and compile

Use `"targets": ["mojo"]` in `tsonic.json`. The entry for the empty application is `src/main.ts`. The following commands build it in the Pixi environment. The empty application exits silently.

```sh
pixi run npx tsonic check
pixi run npx tsonic build
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

The Tsonic build writes `start.mojo`, generated modules, `tsonic_runtime` and `manifest.json`. The next command, printed by the build, names the import directory with `-I` and the executable with `-o`. Run it from the project folder while the [native files](libraries.md) are still there. Running `app` needs no Node installation. Keep any shared libraries used by the program available at run time.

## Change the settings

To put the generated files in `build/native`, use these settings. Use that path in both places in the `mojo build` line. The executable can live outside the generated directory.

```json
{
    "main": "src/main.ts",
    "targets": { "mojo": { "output": "build/native" } }
}
```

For a library used by a Mojo caller, [select exported functions](first-library.md). For a library used only by other Tsonic packages, [distribute the source](../modules/writing-libraries.md).
