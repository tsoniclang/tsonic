# tsonic

The `tsonic` script starts the native compiler installed in your project. Use Node 26.13.1 or later in the 26 series. Keep optional dependencies enabled so npm can select the native compiler.

On Linux x64 use glibc 2.39 or later for Rust and 2.38 or later for the other targets. On Apple silicon use macOS 13.5 or later for the launcher and 14.0 or later for C#.

Check the runtime and native libraries when deploying an application. The C# providers supply c-ares and nghttp2 for Linux (glibc 2.25 and 2.17 respectively). Both libraries and libcrypto target macOS 11.0 on Apple silicon.

In a new project choose one backend. For JavaScript run

```sh
npm init -y
npm install --save-dev tsonic @tsonic/javascript
npx tsonic new js
npx tsonic check
npx tsonic build
```

For Mojo follow the [platform setup](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/mojo/build.md) and install `@tsonic/mojo` instead. Use `npx tsonic new mojo`. The command generates source files. Run the command printed by the build to compile them with Mojo.

Use `npx tsonic --help` for commands and `npx tsonic help js` for JavaScript setup. If npm skipped the host package, run `npm install --include=optional` on the build machine. See [installation](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md).

For C# install `@tsonic/csharp` and run `npx tsonic new csharp`.
For Rust install `@tsonic/rust` and run `npx tsonic new rust`.
Follow the printed setup instructions before running `npx tsonic build`.
Use the printed platform command to compile the generated source.
