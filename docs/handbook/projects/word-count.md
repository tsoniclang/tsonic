---
title: "Count words in files"
description: "Read several order lists and report how often each word occurs. Keep the order in which the words first appear."
spec: ["lld/16-our-libraries.md", "lld/19-regular-expressions.md", "lld/18-text-and-maps.md", "lld/03-ownership.md"]
---

## Decide what counts as a word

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
export function tea(line: string): uint32 {
    let counts = new Map<string, uint32>();
    for (const word of /[A-Za-z]+/.findAll(line)) {
        const name = word.text.lower();
        const previous = counts.get(name) ?? 0;
        counts.set(name, checked(previous + 1));
    }
    return counts.get("tea") ?? 0;
}
```

## Combine files in one map

Give a function permission to [change](../ownership/ownership.md) a map owned by its caller. Passing the same map twice keeps the first count for the second call.

```ts {file="combine.ts" call="combined()" gives="3"}
function add(counts: mut<Map<string, uint32>>, name: string): void {
    const previous = counts.get(name) ?? 0;
    counts.set(name, checked(previous + 1));
}

export function combined(): uint32 {
    let counts = new Map<string, uint32>();
    add(counts, "tea");
    add(counts, "rice");
    add(counts, "tea");
    return counts["tea"] + counts["rice"];
}
```

## Build the word counter

Create a [program](../modules/programs.md) with `src/main.ts` as its entry. Install [the Node library](../modules/packages.md). Save both files below in `src`. The first file reads one order list at a time, so it can let go of each text before reading the next.

```ts {file="report.ts" project="words"}
import { readFileSync } from "node:fs";

function addText(counts: mut<Map<string, uint32>>, text: string): void {
    for (const word of /[A-Za-z]+/.findAll(text)) {
        const name = word.text.lower();
        const previous = counts.get(name) ?? 0;
        counts.set(name, checked(previous + 1));
    }
}

export function report(files: Slice<string>): string {
    let counts = new Map<string, uint32>();
    for (const file of files) {
        const text = readFileSync(file, "utf8");
        addText(counts, text);
    }
    let lines: string[] = [];
    for (const entry of counts) {
        lines.add(`${entry.key} ${entry.value}`);
    }
    return lines.join("\n");
}
```

The entry reads [command-line arguments](../libraries/process.md) as file names. With no arguments it creates two order lists for a demonstration. It removes only the [temporary folder](../libraries/files.md) it created.

```ts {file="main.ts" project="words" prints="tea 3\nrice 2\nbeans 1\n"}
import { argv, stdout } from "node:process";
import { mkdtempSync, rmSync, RmOptions, writeFileSync } from "node:fs";
import { join } from "node:path";
import { report } from "./report.ts";

function example(): string {
    const folder = mkdtempSync("orders-");
    try {
        const morning = join(folder, "morning.txt");
        const evening = join(folder, "evening.txt");
        writeFileSync(morning, "Tea, rice, tea\n");
        writeFileSync(evening, "Rice beans TEA\n");
        return report([morning, evening]);
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        rmSync(folder, cleanup);
    }
}

export function main(): void {
    const args = argv();
    let files: string[] = [];
    for (let i: uint32 = 2; i < args.count; i++) files.add(args[i]);
    const result = files.count === 0 ? example() : report(files);
    if (!result.isEmpty) stdout().write(result + "\n");
}
```

## Run it on your own orders

After [building](../command-line/build.md), run the program without arguments for the example. If you have two files named `monday.txt` and `tuesday.txt`, pass their paths after the script name.

```sh
node out/js/start.mjs
node out/js/start.mjs monday.txt tuesday.txt
```

A word first seen on Monday keeps its position even if Tuesday adds to its count. An unreadable file stops the run before a partial report reaches standard output.
