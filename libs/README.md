# Tsonic libraries

Install the npm package in the application folder. Follow the
[setup guide](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md) for Linux x64 with glibc 2.38 or later
or macOS 13.5 or later on Apple silicon. The launcher uses Node 26 from 26.13.1.

## Target support in Tsonic 0.3.0

| Package | JavaScript | Mojo | C# | Rust |
| --- | --- | --- | --- | --- |
| [Typed JSON](packages/json/README.md) · `@tsonic/json` | Yes | Yes | Yes | Yes |
| [Unfilled storage](packages/memory/README.md) · `@tsonic/memory` | Yes | Yes | Yes | Yes |
| [CPU vectors and masks](packages/simd/README.md) · `@tsonic/simd` | One element at a time | Yes | Yes | Yes |
| [Raw pointers and allocators](packages/pointers/README.md) · `@tsonic/pointers` | No | Yes | Yes | Yes |
| [GPU kernels](packages/gpu/README.md) · `@tsonic/gpu` | Checks kernels, reports no devices | Runs on compatible Linux hardware | No | No |

Each README gives the [target-specific setup](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use).
The packages are Tsonic source. npm installs them, and the C# or Rust
project needs no reference to them.

## Folders

| Folder | Package | Contents |
| --- | --- | --- |
| [`common`](common/README.md) | `@tsonic/common` | Text, collections, threads, patterns and the parts that several packages share |
| [`modules/js/js`](modules/js/js/README.md), [`modules/js/native`](modules/js/native/README.md) | `@tsonic/globals-js`, `@tsonic/globals-native` | The `js:` modules for JavaScript and for the other targets |
| [`modules/node/js`](modules/node/js/README.md), [`modules/node/native`](modules/node/native/README.md) | `@tsonic/node-js`, `@tsonic/node-native` | The `node:` modules for JavaScript and for the other targets |
| [`packages`](packages/) | See the table above | Independent libraries |
| [`platform`](platform/) | `@tsonic/platform-js`, `-csharp`, `-rust`, `-mojo` | The `platform:` operations of each target |
| [`service`](service/README.md) | `@tsonic/service` | Operating system calls for C# and Mojo |

## Native source review

Run `node test/architecture/native-files.test.mjs` from `libs/`.
The check uses `compilers/shared/test/architecture/native-files.mjs`
in the same repository. Set `TSONIC_ROOT` to select another shared
compiler root. The inventory is in `test/architecture/native-files.test.mjs`.
It holds two literal lists covering the entire repository, including
tests. Approved rows require the decision of all three core reviewers.
The list starts empty. Remaining rows freeze unapproved files by path,
physical line count and SHA-256. Remove a row with its file or move it
to approved after a decision. Never add a remaining row. Reject C.
Before publication reject any remaining file in the package payload.
