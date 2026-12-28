# @tsonic/globals-js

Use Node 26.13.1 or later in the 26 series on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon. Keep optional dependencies enabled so npm can select the native compiler. [Set up the project](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md).

`npm install @tsonic/globals-js`

A Tsonic program on JavaScript imports `js:globals` or `js:intl` from this package.

Keep the `js:globals` import when switching targets. Install the
[matching package for JavaScript, Mojo, C# or Rust](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/modules/packages.md#match-the-import-to-the-package)
for Tsonic 0.3.0.

| Module | Contents |
| --- | --- |
| `js:globals` | Console, Math, Number, Date, URI and base64 conversions, numeric parsing, structured cloning |
| `js:globals` | URLs, encoding, fetch and bodies, byte streams, WebSocket, events, cancellation |
| `js:globals` | Timers, performance, observers and Web Crypto |
| `js:intl` | Locale operations, formatters, collation, plural rules, display names and segmentation |

[Scope](https://github.com/tsoniclang/globals-js/blob/main/docs/scope.md) lists every function. [Regular expressions](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/basics/regular-expressions.md) belong to the language and are not part of this library.

## Use

```sh
npm install --save-dev tsonic @tsonic/javascript
npm install @tsonic/globals-js
```

```ts
import { Date, Math, console } from "js:globals";

export function main(): void {
    console.log(`${Math.sqrt(2.0)}`);
    console.log(new Date(0).toISOString());
}
```

With `ambient` in `tsonic.json`, the names need no import:

```json
{ "main": "src/main.ts", "targets": ["js"], "ambient": ["js:globals"] }
```

A name that the program declares or imports itself comes first.
