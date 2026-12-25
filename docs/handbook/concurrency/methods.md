---
title: "Async methods and arrows"
description: "Start a task from a method or an arrow. Choose what the task takes with it before its first wait."
spec: ["lld/15-iteration-and-async.md", "lld/06-closures.md", "lld/09-concurrency.md"]
---

## Read an object in a method

Write `async` before the method name. As in an ordinary [method](../types/methods.md), `this` is the object of the call. Here the method borrows a price list. It reads the price before the wait and keeps a copy.

```ts {file="shop.ts" call="finished(due)" gives="36"}
async function tax(): Task<int32> { return 6; }

class PriceList {
    price: int32;
    constructor(price: int32) { this.price = price; }

    async total(): Task<int32> {
        const price = this.price;
        return price + await tax();
    }
}

export async function due(): Task<int32> {
    const list = new PriceList(30);
    return await list.total();
}
```

Like any [borrow](borrows.md), a borrowed receiver cannot stay in use across a wait. A method can also take ownership of its receiver.

```ts {file="bill.ts" call="finished(print)" gives='"A4 invoice"'}
async function paper(): Task<string> { return "A4"; }

class Bill {
    title: string;
    constructor(title: string) { this.title = title; }

    async render(this: owned<Bill>): Task<string> {
        const size = await paper();
        return size + " " + this.title;
    }
}

export async function print(): Task<string> {
    const bill = new Bill("invoice");
    return await move(bill).render();
}
```

The caller gives away `bill`. Construct the object before starting the method. A constructor, an automatic cleanup method and a method marked `@finish` all run without suspending.

## Give a class an async operation

A static method works without a receiver. Inside an ordinary function an [arrow](../functions/arrows.md) can start a task too. Write `async` before its parameter list.

```ts {file="rates.ts" call="finished(price)" gives="24"}
class Rates {
    static async rate(): Task<int32> { return 8; }
}

export async function price(): Task<int32> {
    const total = async (count: int32): Task<int32> => {
        const rate = await Rates.rate();
        return count * rate;
    };
    return await total(3);
}
```

## Copy what the arrow needs

A variable used from outside an arrow is a [capture](../ownership/closures.md). Even if the arrow takes ownership with `move`, the arrow owns the capture. A task from one call cannot keep borrowing that capture.

```ts {file="rate.ts" refused="SUSPEND03"}
async function tick(): Task<void> {}

export async function price(): Task<int32> {
    const rate = 8;
    const total = move(async (count: int32): Task<int32> => {
        await tick();
        return count * rate;
    });
    return await total(3);
}
```

```errors
return count * rate;
               ^ SUSPEND03 Something that is borrowed or locked here cannot stay so while the function waits.
```

## Run two calls of one arrow

Copy the rate into a local inside the arrow before its first wait. Each call now owns its rate and quantity. The same arrow can start another task before the first ends.

```ts {file="invoice.ts" call="finished(invoice)" gives='"First 24, second 40, total 64"'}
import { schedulerWait } from "node:timers/promises";

function line(label: string, cents: int32): string {
    return `${label} ${cents}`;
}

export async function invoice(): Task<string> {
    const rate = 8;
    const total = move(async (count: int32): Task<int32> => {
        const unit = rate;
        await schedulerWait(1);
        return count * unit;
    });

    const first = total(3);
    const second = total(5);
    const a = await move(first);
    const b = await move(second);

    let report = line("First", a);
    report += ", ";
    report += line("second", b);
    report += ", ";
    report += line("total", a + b);
    return report;
}
```

A copy that still borrows data has the same lifetime restriction as the original. To send several results from one call, write a [generator](async-sequences.md) as a function or method. Arrows cannot be generators.
