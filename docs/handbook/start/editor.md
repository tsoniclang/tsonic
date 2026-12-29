---
title: "TypeScript editors"
description: "Resolve the language names and installed libraries in an editor."
spec: ["../../cli/command/design/21-command.md"]
---

## Open the project folder

Install the `tsonic` package in the project and open the folder containing
`tsconfig.json`. Use the project's TypeScript version. The configuration
written by `tsonic new` selects the declarations in `tsonic/types`,
disables JavaScript emission and searches for target-specific files first.
For example a JavaScript project looks for `price.js.ts` before `price.ts`.

The corresponding file names are `price.mojo.ts`, `price.csharp.ts`
and `price.rust.ts`. Import `./price` in shared code and run
[the check for the selected target](../command-line/check.md).

The declarations supply names such as `int32`, `owned`, `mut` and `drop`.
A growable list is written `int32[]`. The editor follows `node:*`, `js:*`
and `gpu:*` to declarations in installed packages. If a package's import name
differs from its npm name, add a matching entry in `compilerOptions.paths`.
Running `new` keeps an existing configuration.

## Check the program with Tsonic

TypeScript treats the numeric widths as numbers. It cannot check whether
a value moved, a loan expired or a target accepts a particular operation.
Use `tsonic check` for those decisions. The editor can also report errors
in valid Tsonic programs. These are common examples.

| Tsonic form | What the editor reports | Why |
| --- | --- | --- |
| `int32[4]` | Missing index | TypeScript reads a type lookup at key 4. |
| `a + b` on classes | Invalid operands | TypeScript has no class operators. |
| Two exported overload bodies | TS2323 and TS2393 | TypeScript expects one implementation. |
| `borrow<T, source>` or `Index<left>` | A value used as a type | TypeScript expects a type argument. |
| `N` in a loop bound | A type used as a value | TypeScript has no compile-time value parameters. |
| `case is<Offer>:` | Incomparable types or a missing field | TypeScript sees a function in the case and cannot narrow the value. |
| `let [a, b]: mut<Slice<T>> = list.split(i)` | Incompatible types | Tsonic applies the annotation to each half. TypeScript applies it to the pair. |
| `for (const item of rows)` on a class with `[operators.iterate]` | Missing iterator | Tsonic uses a cursor with `[operators.next]`. TypeScript looks for a JavaScript iterator. |

Installed Tsonic packages supply a declaration for each public overload.
If a class also has a private constructor for an internal handle, the
editor sees only the public ways to construct it. A class with only a
private constructor still has no public constructor. The duplicate
implementation diagnostic can still occur in your own code.
