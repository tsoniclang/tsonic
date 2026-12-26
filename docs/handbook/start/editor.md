---
title: "TypeScript editors"
description: "Resolve the language names and installed libraries in an editor."
spec: ["lld/21-command.md"]
---

## Open the project folder

Install the `tsonic` package in the project and open the folder containing
`tsconfig.json`. Use the project's TypeScript version. The configuration
written by `tsonic new` selects the declarations in `tsonic/types`,
disables JavaScript emission and searches for target-specific files first.
For example a JavaScript project looks for `price.js.ts` before `price.ts`.

The declarations supply names such as `int32`, `owned`, `mut` and `drop`.
A growable list is written `int32[]`. The editor follows `node:*`, `js:*`
and `gpu:*` to declarations in installed packages. If a package's import name
differs from its npm name, add a matching entry in `compilerOptions.paths`.
Running `new` keeps an existing configuration.

## Check the program with Tsonic

TypeScript treats the numeric widths as numbers. It cannot check whether
a value moved, a loan expired or a target accepts a particular operation.
Use `tsonic check` for those decisions.

Some correct programs receive editor diagnostics. TypeScript treats
`int32[4]` as indexed access to a type, rejects arithmetic on classes
with Tsonic operators and expects one implementation for an overloaded
function. Two bodies for the same exported name can produce TS2323
(repeated export) and TS2393 (duplicate implementation). A parameter used as an origin is a value in
TypeScript. Packaged libraries supply signatures for every overload. Keep the Tsonic form when the language checker accepts it.
