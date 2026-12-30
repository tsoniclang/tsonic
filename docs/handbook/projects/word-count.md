---
title: "Count words in files"
description: "Read several order lists and report how often each word occurs. List the most frequent words first."
spec: ["LANGUAGE.md", "VALUES.md", "OWNERSHIP.md"]
---

## Decide what counts as a word

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

In these order lists, a word is a run of English letters. The [pattern](../basics/regular-expressions.md) `[A-Za-z]+` accepts one or more of those letters. Punctuation, numbers and spaces separate words. Other alphabets need a different rule.

```ts {file="words.ts" call='count("Tea, rice! 2 tea")' gives="3"}
export function count(line: string): uint32 {
    let total: uint32 = 0;
    for (const word of /[A-Za-z]+/.findAll(line)) {
        total += 1;
    }
    return total;
}
```

## Count different spellings together

Make each word lowercase before looking it up in a [map](../collections/maps.md). Start at zero when the word has no entry. The [checked addition](../basics/arithmetic.md) reports a count too large for `uint32`.

```ts {file="tea.ts" call='tea("Tea, RICE, tea")' gives="2"}
import { add as checkedAdd } from "common:checked";

export function tea(line: string): uint32 {
    let counts = new Map<string, uint32>();
    for (const word of /[A-Za-z]+/.findAll(line)) {
        const name = word.text.toLowercase();
        const previous = counts.get(name) ?? 0;
        counts.set(name, checkedAdd(previous, 1));
    }
    return counts.get("tea") ?? 0;
}
```

## Combine files in one map

Give a function permission to [change](../ownership/ownership.md) a map owned by its caller. Passing the same map twice keeps the first count for the second call.

```ts {file="combine.ts" call="combined()" gives="3"}
import { add as checkedAdd } from "common:checked";

function add(counts: mut<Map<string, uint32>>, name: string): void {
    const previous = counts.get(name) ?? 0;
    counts.set(name, checkedAdd(previous, 1));
}

export function combined(): uint32 {
    let counts = new Map<string, uint32>();
    add(counts, "tea");
    add(counts, "rice");
    add(counts, "tea");
    return counts["tea"] + counts["rice"];
}
```

## Put the most frequent words first

Create a [program](../modules/programs.md) with `src/main.ts` as its entry. Install [the Node library](../modules/packages.md). Save the next three files in `src`.

First sort a list by a comparison supplied by the caller. The [merge sort](../collections/algorithms.md) joins neighbouring runs. It keeps equal counts in their original order, so the first word seen wins a tie.

```ts {file="sort.ts" project="words"}
import { Copy } from "lang:capabilities";

function boundary(from: uint32, width: uint32, count: uint32): uint32 {
    return width >= count - from ? count : from + width;
}

export function sort<T extends Copy>(
    items: mut<T[]>, before: (a: T, b: T) => boolean
): void {
    let width: uint32 = 1;
    while (width < items.len()) {
        let next: T[] = [];
        next.reserve(items.len());
        let start: uint32 = 0;
        while (start < items.len()) {
            const middle = boundary(start, width, items.len());
            const end = boundary(middle, width, items.len());
            let a = start;
            let b = middle;
            while (a < middle || b < end) {
                if (a === middle ||
                    (b < end && before(items[b], items[a]))) {
                    next.push(items[b]);
                    b++;
                } else {
                    next.push(items[a]);
                    a++;
                }
            }
            start = end;
        }
        items = move(next);
        width = boundary(width, width, items.len());
    }
}
```

## Stop at the requested count

The report reads one file at a time, then transfers each word and count to a list. The comparison puts larger counts first. The loop stops at the requested number or the end of the list, whichever comes first.

```ts {file="report.ts" project="words"}
import { add as checkedAdd } from "common:checked";
import { readFileSync } from "node:fs";
import { sort } from "./sort.ts";

type Word = { name: string, count: uint32 };

function addText(counts: mut<Map<string, uint32>>, text: string): void {
    for (const word of /[A-Za-z]+/.findAll(text)) {
        const name = word.text.toLowercase();
        const previous = counts.get(name) ?? 0;
        counts.set(name, checkedAdd(previous, 1));
    }
}

export function report(files: Slice<string>, limit: uint32): string {
    let counts = new Map<string, uint32>();
    for (const file of files) {
        const text = readFileSync(file, "utf8");
        addText(counts, text);
    }
    let words: Word[] = [];
    for (const entry of counts) {
        words.push({ name: entry.key, count: entry.value });
    }
    sort<Word>(words, (a, b) => a.count > b.count);
    let lines: string[] = [];
    for (let i: uint32 = 0; i < limit && i < words.len(); i++) {
        const word = words[i];
        lines.push(`${word.name} ${word.count}`);
    }
    return lines.join("\n");
}
```

## Read the number and file names

The first [command-line argument](../libraries/process.md) you supply is the number of rows to print. The rest are file names. Without file names, the program creates two order lists for a demonstration. It removes only its own [temporary folder](../libraries/files.md).

```ts {file="main.ts" project="words" prints="tea 3\nrice 2\n"}
import { argv, stdout } from "node:process";
import { mkdtempSync, rmSync, RmOptions, writeFileSync } from "node:fs";
import { join } from "node:path";
import { report } from "./report.ts";

function example(limit: uint32): string {
    const folder = mkdtempSync("orders-");
    try {
        const morning = join(folder, "morning.txt");
        const evening = join(folder, "evening.txt");
        writeFileSync(morning, "Beans, rice, tea\n");
        writeFileSync(evening, "Rice tea TEA\n");
        return report([morning, evening], limit);
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        rmSync(folder, cleanup);
    }
}

export function main(): void {
    const args = argv();
    const limit = parseUint32(args.len() > 2 ? args[2] : "2");
    if (limit === null) {
        throw new Error("Expected a row count");
    }
    let files: string[] = [];
    for (let i: uint32 = 3; i < args.len(); i++) {
        files.push(args[i]);
    }
    const result = files.len() === 0
        ? example(limit)
        : report(files, limit);
    if (!result.isEmpty()) {
        stdout().write(result + "\n");
    }
}
```

## Run it on your own orders

After [building](../command-line/build.md), run without arguments for the two most frequent words in the example. To print the first ten from two files named `monday.txt` and `tuesday.txt`, give the limit and both paths.

```sh
node out/js/start.mjs
node out/js/start.mjs 10 monday.txt tuesday.txt
```

For Mojo, run these commands.

```sh
./app
./app 10 monday.txt tuesday.txt
```

For C# run the `dotnet build` line that Tsonic printed. Pass program arguments after `--`.

```sh
dotnet run -c Release --no-build
dotnet run -c Release --no-build -- 10 monday.txt tuesday.txt
```

For Rust use the same separator.

```sh
cargo run --release
cargo run --release -- 10 monday.txt tuesday.txt
```

A zero limit prints nothing. An unreadable file stops the run before a partial report reaches standard output.
