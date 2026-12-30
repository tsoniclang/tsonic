---
title: "Automatic imports and slash literals"
description: "Choose names available in every file and the function that reads a slash literal in this package."
spec: ["LANGUAGE.md", "../../compilers/shared/design/HLD.md"]
---

## Choose the names a file can use

`autoImport` lists modules whose public names are available without an
explicit import. `slash` selects the one function that reads literals such
as `/tea/i`. The settings belong to the package containing the source
file. Dependencies keep their own settings.

For the standard library, include these settings in `tsonic.json`.

```json
{
    "targets": ["js"],
    "autoImport": ["lang:defaults", "common:prelude"],
    "slash": { "module": "common:pattern", "export": "literal" }
}
```

Here `lang:defaults` supplies `uint32`. `common:prelude` supplies the
`trim` operation and `Map`. The selected factory produces the pattern.

```ts sketch
export function price(input: string): uint32 {
    let prices = new Map<string, uint32>();
    prices.set("tea", 3);
    if (/^tea$/i.test(input.trim())) { return prices["tea"]; }
    return 0;
}
```

Omitting `autoImport` gives `["lang:defaults"]`. Use `"lang:all"` for every [name of the language](../reference/names.md). An explicit list replaces
that default. With `[]`, import each name you need. Local declarations
win over file names and explicit imports. These win over automatic
imports. When two automatic imports offer different declarations with
one name, use an explicit import to select one. List order has no effect.

## Supply a grammar from your package

Create a [source library](writing-libraries.md) called `marks`. Give it
this `tsonic.json` and put its public functions in `src/index.ts`.

```json {file="tsonic.json" project="marks"}
{
    "name": "marks",
    "targets": ["js"],
    "autoImport": ["lang:defaults"]
}
```

Here each `x` means one unit. The only accepted flag is `i`. The compiler
passes the original text between the slashes and the flags separately.
The factory returns a number on success. It reports the first bad
character with a zero-based offset.

```ts {file="index.ts" project="marks"}
type Problem = { flags: boolean, offset: uint32, reason: string };
type Result =
    | { value: uint32, error: null }
    | { value: null, error: Problem };

export function literal(pattern: string, flags: string): Result {
    let n: uint32 = 0;
    for (const c of pattern) {
        if (c.code !== 120) {
            return { value: null, error: {
                flags: false, offset: n, reason: "Expected x"
            } };
        }
        n += 1;
    }
    if (flags !== "i") {
        return { value: null, error: {
            flags: true, offset: 0, reason: "Expected i"
        } };
    }
    return { value: n, error: null };
}

export function pairs(n: uint32): uint32 { return n / 2; }
```

Check the library in its folder.

```sh {project="marks"}
npx tsonic check
```

Use a synchronous, nongeneric function that can run at compile time.
Both inputs are read-only strings. The success value must be non-null
constant data. `flags: true` selects the flag text for the diagnostic.
Here all valid characters are ASCII, so the number already accepted is
also the offset of the first invalid character.

## Use the library in another package

[Install](packages.md) `marks` in the application. Put these settings
in the application’s `tsonic.json` and the function in `src/index.ts`.

```json
{
    "targets": ["js"],
    "autoImport": ["lang:defaults", "marks"],
    "slash": { "module": "marks", "export": "literal" }
}
```

```ts sketch
export function boxes(): uint32 {
    const units: uint32 = /xxxx/i;
    return pairs(units);
}
```

`/xxxx/i` gives 4 at compile time. `boxes()` returns 2. The spelling
`/xax/i` reports `Expected x` at the `a`. Without `marks` in `autoImport`,
`import { pairs } from "marks"` makes this example work with the same
`slash` setting. Without `slash`, a literal reports `LINK07` even if
`literal` is visible by name.
