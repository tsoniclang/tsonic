# Tsonic libraries

Install the npm package in the application folder. Follow the
[setup guide](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md) for Linux x64 with glibc 2.38 or later
or macOS 13.5 or later on Apple silicon. The launcher uses Node 26 from 26.13.1.

## Target support in Tsonic 0.3.0

| Package | JavaScript | Mojo | C# | Rust |
| --- | --- | --- | --- | --- |
| [Typed JSON](json/README.md) · `@tsonic/json` | Yes | Yes | Yes | Yes |
| [Unfilled storage](memory/README.md) · `@tsonic/memory` | Yes | Yes | Yes | Yes |
| [CPU vectors and masks](simd/README.md) · `@tsonic/simd` | One element at a time | Yes | Yes | Yes |
| [Raw pointers and allocators](pointers/README.md) · `@tsonic/pointers` | No | Yes | Yes | Yes |
| [GPU kernels](gpu/README.md) · `@tsonic/gpu` | Checks kernels, reports no devices | Runs on compatible Linux hardware | No | No |

Each README gives the [target-specific setup](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use). For packages
with native files, reference the installed project from the [C# application](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/csharp/libraries.md)
or add the crate as a [Cargo path dependency](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/rust/libraries.md).

## Native source review

Keep handwritten C#, Rust and Mojo code out of new work unless the
three core reviewers have explicitly approved the exact source.
No C is permitted. The two lists in `test/architecture/native/` cover
the repository, including tests. `approved.tsv` starts empty.
`remaining.tsv` freezes existing unapproved files by path, line count
and content digest. An unapproved file may disappear, never grow or
be replaced with another implementation. Do not publish a package
that contains an unapproved file.

The shared check in `libs/test/architecture/native.mjs` compares the
lists with the source tree and the history from the release baseline.
It reports the file and reason on a mismatch. Run it with
`npm run check:native`. Publication also checks the package file list.
