# Known gaps of the handbook check

- Mojo, C# and Rust: no accepted example of `sample.md` has run yet. The compilers of 2026-12-29 and 2026-12-30 fail on the import of `js:console`, which the generated `main` uses. Mojo: "A fresh worker is missing its checked launch". C#: `CSHARP_LINK` in `libs/common/src/rc.ts:49`. Rust: `RUST_LINK` "Result conversion does not match the declared Rust return type" for `std::ffi`. Refused examples and projects run on all three.
- `docs/handbook/javascript/limits.md:37` and `:43` call with `new Uint8Array(…)` and an arrow. Arguments are literals, so these two belong into projects with commands.
- `docs/handbook/modules/package-settings.md:47` shows settings without a `sh` block.
- `docs/handbook/reference/generated-code.md:50` has a fence without attributes in braces.
- A compiler fault that names no example stops the check of all accepted examples of a run.
- The refused examples do not go through the public API of the packages. It leaves the reader of native files to the caller, and three of the four packages do not export one. One process evaluates the entry of the command for each example.
- `new`: the command contracts of the four targets have not run with the new settings. The compiler needs more than 8 GB to build itself. The module counts 73 (JavaScript) and 119 (Mojo) are measured with older commands; for Mojo the measured difference of 2 is added to the old count.
