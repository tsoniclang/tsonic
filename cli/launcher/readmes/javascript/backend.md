# @tsonic/javascript

Generate JavaScript from Tsonic source. Use Node 26.13.1 or later in the 26 series on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon. Keep optional dependencies enabled so npm can select the native compiler.

Run the generated modules under Node. Install `@tsonic/node-js` for `node:` and `@tsonic/globals-js` for `js:`.

```sh
npm install --save-dev tsonic @tsonic/javascript
npx tsonic new js
npx tsonic check
npx tsonic build
```

Run `new` only in a fresh project. [Build instructions](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/javascript/build.md).
