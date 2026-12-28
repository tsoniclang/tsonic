---
title: "Read an application configuration"
description: "Read a JSON file for a report generator. Require an output folder, check the page size and supply a title when the file omits it."
spec: ["lld/16-our-libraries.md", "lld/20-records-and-patterns.md", "lld/08-failure.md"]
---

## Describe the file

A report generator needs a folder for its output and the number of rows on each page. A title is optional. Start with a [record](../types/records.md) describing those fields. The [JSON library](../libraries/json.md) reads the number directly as an unsigned integer.

```ts {file="rows.ts" call="pageSize()" gives="30"}
import { parse } from "@tsonic/json";

type Settings = { folder: string, rows: uint32, title: string | null };

export function pageSize(): uint32 {
    const input = '{"folder":"reports","rows":30}';
    const settings = parse<Settings>(input);
    return settings.rows;
}
```

## Keep numbers as numbers

Quotes change the type of a JSON value. When the input has the wrong type the message includes the path and position in the file. Here the reader needs to remove the quotes around 30.

```ts {file="invalid.ts" call="load()" throws="$.rows — expected number at UTF-16 offset 8"}
import { parse } from "@tsonic/json";

export function load(): void {
    parse<{ rows: uint32 }>('{"rows":"30"}');
}
```

## Choose the default title

The program needs a string to print, even when the file has no title. `??` supplies a title for `null` and preserves an empty string.

```ts {file="title.ts" call='[title(null), title(""), title("Weekly")]' gives='["Sales", "", "Weekly"]'}
export function title(name: string | null): string {
    return name ?? "Sales";
}
```

## Separate the input from the settings you use

Put the next two files in `src`. Install [the Node library and JSON package](../modules/packages.md). Set `src/main.ts` as the [entry](../modules/programs.md). A file with the right types can still have an unusable page size. The constructor checks those rules once. Every report that receives a `Report` can use its fields directly.

```ts {file="report.ts" project="config"}
import { parse } from "@tsonic/json";

type Settings = { folder: string, rows: uint32, title: string | null };

export class Report {
    readonly folder: string;
    readonly rows: uint32;
    readonly title: string;

    constructor(settings: Settings) {
        const folder = settings.folder.trim();
        if (folder.isEmpty()) {
            throw new Error("Choose an output folder");
        }
        if (settings.rows === 0 || settings.rows > 1000) {
            throw new Error("Choose 1 to 1000 rows per page");
        }
        this.folder = folder;
        this.rows = settings.rows;
        this.title = settings.title ?? "Sales";
    }

    pages(items: uint32): uint32 {
        if (items === 0) { return 0; }
        return 1 + (items - 1) / this.rows;
    }
}

export function readReport(input: string): Report {
    const settings = parse<Settings>(input);
    return new Report(settings);
}
```

For a nonempty report the first item starts page one. Every full group of `rows` items after that first item starts another page. Subtracting one before division keeps the calculation in range even for the largest `uint32`.

## Read a file and report a mistake

The example writes a file inside a [temporary folder](../libraries/files.md), reads it, then tries the same calculation with an invalid page size. A report of 61 items at 30 per page needs three pages.

```ts {file="main.ts" project="config" prints="Sales in reports, 3 pages\nChoose 1 to 1000 rows per page\n"}
import {
    readFileSync, mkdtempSync, rmSync, RmOptions, writeFileSync
} from "node:fs";
import { join } from "node:path";
import { stdout } from "node:process";
import { readReport } from "./report.ts";

function describe(file: string): void {
    const text = readFileSync(file, "utf8");
    const report = readReport(text);
    const pages = report.pages(61);
    stdout().write(
        `${report.title} in ${report.folder}, ${pages} pages\n`
    );
}

export function main(): void {
    const folder = mkdtempSync("settings-");
    try {
        const file = join(folder, "report.json");
        writeFileSync(file, '{"folder":"reports","rows":30}');
        describe(file);
        writeFileSync(file, '{"folder":"reports","rows":0}');
        try {
            describe(file);
        } catch (error) {
            stdout().write(error.message + "\n");
        }
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        rmSync(folder, cleanup);
    }
}
```

The parser ignores extra fields with valid JSON values. A misspelled required field therefore causes a missing-field error. A misspelled optional title instead leaves the default in place.
