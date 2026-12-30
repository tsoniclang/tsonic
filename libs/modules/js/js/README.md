# @tsonic/globals-js

Use Node 26.13.1 or later in the 26 series on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon. Keep optional dependencies enabled so npm can select the native compiler. [Set up the project](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md).

`npm install @tsonic/globals-js`

A Tsonic program on JavaScript imports modules such as `js:console` from this package.

Keep each import when switching targets. Install the
[matching package for JavaScript, Mojo, C# or Rust](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/modules/packages.md#match-the-import-to-the-package)
for Tsonic 0.3.0.

[Scope](docs/scope.md) lists every function. [Regular expressions](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/basics/regular-expressions.md) belong to the language and are not part of this library.

## Use

```sh
npm install --save-dev tsonic @tsonic/javascript
npm install @tsonic/globals-js
```

```ts
import { Date } from "js:date";
import { Math } from "js:math";
import { console } from "js:console";

export function main(): void {
    console.log(`${Math.sqrt(2.0)}`);
    console.log(new Date(0).toISOString());
}
```

With `autoImport` in `tsonic.json`, the names need no import. The list replaces the default, so it also names `lang:defaults`.

```json
{ "main": "src/main.ts", "targets": ["js"], "autoImport": ["lang:defaults", "js:console", "js:date", "js:math"] }
```

A name that the program declares or imports itself comes first.
