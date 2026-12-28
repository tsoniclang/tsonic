---
title: "Waiting for a sequence"
description: "Produce items that take time to arrive. Read them with for await and stop without asking for more."
spec: ["lld/15-iteration-and-async.md", "lld/09-concurrency.md", "RESOURCES.md"]
---

## Wait for each item

An `async function*` can both wait for work with `await` and deliver an item with `yield`. The call gives an `AsyncSequence<T>`. Its reader asks for an item and waits for it on each pass through `for await`.

```ts {file="readings.ts" call="await peak()" gives="21"}
import { schedulerWait } from "node:timers/promises";

async function* readings(): AsyncSequence<int32> {
    yield 18;
    await schedulerWait(1);
    yield 21;
}

export async function peak(): Task<int32> {
    let highest = 0;
    for await (const value of readings()) {
        if (value > highest) { highest = value; }
    }
    return highest;
}
```

The generator prepares no items in advance. Its body starts on the first request. It reaches the timer only after the reader asks again. A value of `null` in a sequence whose type allows it is an item like any other. The end comes when the body finishes.

## Choose the right loop

Only an async function can use `for await`. The loop needs an async sequence. Use `for` without `await` for ordinary [sequences](sequences.md) and lists.

```ts {file="parts.ts" refused="LOOP03"}
function* parts(): Sequence<int32> { yield 3; }

export async function total(): Task<int32> {
    let result = 0;
    for await (const part of parts()) {
        result += part;
    }
    return result;
}
```

```errors
for await (const part of parts()) {
                         ^ LOOP03 expected AsyncSequence found Sequence<int32> A loop needs an array, list, slice, map, set, text, sequence or one applicable pair of operators.iterate and operators.next. A for await loop needs an AsyncSequence. Use a plain for loop with a synchronous sequence.
```

Use a plain loop if the items arrive immediately. Its body can still wait for work on each item.

```ts {file="parts.ts" call="await total()" gives="8"}
function* parts(): Sequence<int32> { yield 3; yield 5; }
async function weigh(part: int32): Task<int32> { return part; }

export async function total(): Task<int32> {
    let result = 0;
    for (const part of parts()) {
        const weight = await weigh(part);
        result += weight;
    }
    return result;
}
```

## Start with items you already have

Inside an async generator, `yield*` can relay an ordinary sequence or an async sequence. Both must give the same item type.

```ts {file="history.ts" call="await history()" gives='"saved new"'}
function* saved(): Sequence<string> { yield "saved"; }
async function* recent(): AsyncSequence<string> { yield "new"; }

async function* entries(): AsyncSequence<string> {
    yield* saved();
    yield* recent();
}

export async function history(): Task<string> {
    let result = "";
    for await (const entry of entries()) {
        if (result !== "") { result += " "; }
        result += entry;
    }
    return result;
}
```

## Stop making requests

The reader owns the sequence. Leaving the loop early closes it. The [target](../reference/targets.md#tasks-and-async-sequences) determines how a pending request finishes and which error reaches the reader if the body and cleanup both fail.

A native caller also needs to drive the producer. A .NET caller uses
the [C# host](../csharp/embedding.md#call-a-library-with-tasks) for an
async entry. A Rust caller uses the
[thread loop](../rust/embedding.md#call-a-library-with-tasks).
To consume a sequence inside the program, keep the `for await` loop in
Tsonic and return the value you need to the caller.

| Where the generator stopped | What closing does |
| --- | --- |
| Before its first request | Release its inputs without entering its body |
| Waiting for work | Close the task, then run cleanup |
| Item ready but still in the generator | Release the item, then run cleanup |
| Item handed to the reader | Run cleanup, leaving the item with the reader |
| Already ended | Nothing |

A waiting item has to survive until it is taken or released. It must own its contents and cannot need [explicit completion](../errors/finish.md). Every step follows the [rules about borrows](borrows.md).

## Stop at the first complete page

Here the caller needs three names. The source has four, then an error. Filling the page closes the sequence before that error. Asking for a larger page reaches it. The reader handles that failure around the whole loop.

```ts {file="page.ts" call='[await page(3), await page(5)]' gives='["Ana, Raj, Li", "Ana, Raj, Li, Dan (Lost connection)"]'}
import { schedulerWait } from "node:timers/promises";

async function* names(): AsyncSequence<string> {
    yield "Ana";
    yield "Raj";
    await schedulerWait(1);
    yield "Li";
    yield "Dan";
    throw new Error("Lost connection");
}

export async function page(limit: int32): Task<string> {
    if (limit <= 0) { return ""; }
    let text = "";
    let count = 0;
    try {
        for await (const name of names()) {
            if (count > 0) { text += ", "; }
            text += name;
            count += 1;
            if (count === limit) { break; }
        }
    } catch (error) {
        return text + " (" + error.message + ")";
    }
    return text;
}
```

`page(3)` finishes with the third name. `page(5)` also reads Dan and reports the lost connection.
