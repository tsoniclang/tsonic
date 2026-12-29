# @tsonic/mojo

Generate Mojo from Tsonic source. Use Node 26.13.1 or later in the 26 series on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon. Keep optional dependencies enabled so npm can select the native compiler.

Prepare a Pixi workspace with Mojo 1.3.0 first. Compile the generated source with the command printed by the build. Install `@tsonic/node-native` or `@tsonic/globals-native` for the corresponding imports. GPU execution is unavailable on macOS.

```sh
npm install --save-dev tsonic @tsonic/mojo
pixi run npx tsonic new mojo
pixi run npx tsonic check
pixi run npx tsonic build
```

Run `new` only in a fresh project. [Build instructions](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/mojo/build.md).
