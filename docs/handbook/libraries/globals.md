---
title: "Numbers, dates, URLs and timers"
description: "Use the JavaScript globals library for calculations, dates and web addresses. Choose between a timer callback and a wait in an async function."
spec: ["LANGUAGE.md", "RESOURCES.md"]
---

## Import a global name

The [globals package](../modules/packages.md#match-the-import-to-the-package)
supplies common JavaScript operations on every target. Install the
package for your backend and import each name from its module. The
[table of modules](modules.md#choose-a-javascript-module) lists them.

In this library, `Math.round` takes the nearer integer and breaks a tie towards positive infinity. A direct call to Mojo’s own `round(2.5)` gives 2. Arithmetic, numeric parsing, limits and the last digits of math functions can vary by target.

```ts {file="round.ts" prints="3\n-2\n"}
import { console } from "js:console";
import { Math } from "js:math";

export function main(): void {
    console.log(`${Math.round(2.5)}`);
    console.log(`${Math.round(-2.5)}`);
}
```

A module listed in [`autoImport`](../modules/package-settings.md) makes its exports available throughout the package, including files without imports.

```ts {file="distance.ts" call="distance()" gives="5"}
import { Math } from "js:math";

export function distance(): float64 {
    return Math.sqrt(3.0 * 3.0 + 4.0 * 4.0);
}
```

## Read a date

`Date.parse` returns a count of milliseconds since the start of 1970 in UTC, or `null`. Construct a date from that count to format it. A date on its own means midnight in UTC. A time needs an explicit zone. The suffix `Z` means UTC.

```ts {file="dates.ts" prints="2024-02-29T00:00:00.000Z\n2026-05-15T08:00:00.000Z\ninvalid\ninvalid\n"}
import { console } from "js:console";
import { Date } from "js:date";

function show(input: string): void {
    const time = Date.parse(input);
    if (time === null) {
        console.log("invalid");
        return;
    }
    const date = new Date(time);
    console.log(date.toISOString());
}

export function main(): void {
    show("2024-02-29");
    show("2026-05-15T10:00+02:00");
    show("2023-02-29");
    show("2026-05-15T10:00");
}
```

A nonexistent day stays invalid. A time without a zone cannot silently take the computer's time zone. Years from 0 through 99 keep their written value.

## Build a link

The `URL` constructor accepts a path relative to a base address. Add a value through `searchParams` to encode spaces and punctuation. The change belongs to the same URL.

```ts {file="link.ts" call="search()" gives='"https://example.org/search?q=tea+%26+rice"'}
import { URL } from "js:url";

export function search(): string {
    let url = new URL("../search", "https://example.org/shop/");
    url.searchParams().append("q", "tea & rice");
    return url.href();
}
```

## Run a timer

`setTimeout` takes a function and a delay in milliseconds. The delay sets when the callback becomes eligible. Other work can make the actual call later.

On Mojo, C# and Rust, returning normally from `main` lets background
tasks finish. A timer or listener alone does not keep the program
running. Node normally keeps running for a referenced timer.

For the same behaviour on all four targets, wait for the work you need.
Here `main` waits until the callback signals that it finished.

```ts {file="wait.ts" prints="Started\nDone\n"}
import { Rc } from "common:rc";
import { Atomic } from "common:atomic";
import { console } from "js:console";
import { setTimeout } from "js:timers";
import { setTimeout as wait } from "node:timers/promises";

export async function main(): Task<void> {
    const done = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const signal = done.clone();
    setTimeout(move((): void => {
        console.log("Done");
        signal.value.store(true);
    }), 1);
    console.log("Started");
    while (!done.value.load()) {
        await wait(1);
    }
}
```

## Cancel a timer

`setTimeout` from `js:timers` returns a `Timer`. Call `cancel` on it to stop a pending call. `setInterval` returns one too.

```ts {file="cancel.ts" prints="Ready\n"}
import { console } from "js:console";
import { setTimeout } from "js:timers";

export function main(): void {
    const reminder = setTimeout((): void => {
        console.log("Still waiting");
    }, 1000);
    reminder.cancel();
    console.log("Ready");
}
```

## Wait between attempts

If the next statement should wait, use `setTimeout` from `node:timers/promises`. It gives a task. The example imports it under the name `wait`. This program checks for a report up to three times. It waits only between checks.

```ts {file="retry.ts" prints="Attempt 1\nAttempt 2\nReport ready\n"}
import { console } from "js:console";
import { setTimeout as wait } from "node:timers/promises";

class Reports {
    private checks: int32;

    constructor() { this.checks = 0; }

    ready(this: mut<Reports>): boolean {
        this.checks += 1;
        return this.checks >= 2;
    }
}

async function waitForReport(): Task<boolean> {
    let reports = new Reports();
    for (let attempt = 1; attempt <= 3; attempt += 1) {
        console.log(`Attempt ${attempt}`);
        if (reports.ready()) { return true; }
        if (attempt < 3) { await wait(1); }
    }
    return false;
}

export async function main(): Task<void> {
    const ready = await waitForReport();
    console.log(ready ? "Report ready" : "Report unavailable");
}
```
