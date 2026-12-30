---
title: "Sharing ownership"
description: "Keep one object alive while several parts of a program need it. Copy a handle to add an owner and move it to pass ownership on."
spec: ["RESOURCES.md"]
---

## Give two owners one value

Choose `Rc<T>` by default when several owners need one value on one
thread. It counts the owners without atomic operations. The constructor
takes ownership of the input. Read the content through `.value`. This
borrows it from that handle. A class of your own can
[offer `.value`](../types/operators.md#give-access-to-the-content-with-value) in the same way.

```ts {file="style.ts" call="headings()" gives='"News 18, Weather 18"'}
import { Rc } from "common:rc";

class Style {
    size: int32;
    constructor(size: int32) { this.size = size; }
}

export function headings(): string {
    const news = new Rc<Style>(new Style(18));
    const weather = news.clone();
    return `News ${news.value.size}, Weather ${weather.value.size}`;
}
```

`news.clone()` makes a second handle for the same style. It leaves the first handle in place. Each handle is an owner. The value gets [cleaned up](../errors/cleanup.md) once when the last owner goes away.

## Send an owner to a worker

Choose `Arc<T>` from `common:arc` when a handle crosses a thread boundary.
Its count uses atomic operations. Both `Send` and `Sync` must hold for `T`
to share this way. The following example needs a target with shared threads.

```ts sketch
import { Arc } from "common:arc";
import { spawn } from "common:threads";

export function total(): int32 {
    const price = new Arc<int32>(21);
    const worker = price.clone();
    const job = spawn<int32>(move((): int32 => worker.value));
    return price.value + move(job).join();
}
```

Each handle keeps the same price alive. A clone copies the handle.
Use `price.ptrEq(other)` to check whether two handles refer to one
allocation. A counter that workers change needs its own [lock](locks.md)
or [atomic operations](atomic.md).

## Give someone your handle

Use [`move`](../ownership/ownership.md) to hand over a handle you no longer need. A function taking an `Rc` for reading only borrows the handle. An `owned` input can keep it.

```ts {file="banner.ts" call="banner()" gives='"Summer offers"'}
import { Rc } from "common:rc";

class Banner {
    words: Rc<string>;
    constructor(words: owned<Rc<string>>) {
        this.words = move(words);
    }
}

export function banner(): string {
    const title = new Rc<string>("Summer offers");
    const top = new Banner(move(title));
    return top.words.value;
}
```

The data must stand on its own. A borrow from the caller could expire while other owners still exist. A value that [must be finished](../errors/finish.md) would require a decision that the last handle cannot make for you.

## Keep the shared value read-only

Even a variable declared with `let` gives read access through `value`. The following helper needs permission to change the style. It cannot receive that permission through the handle.

```ts {file="style.ts" refused="ACCESS01"}
import { Rc } from "common:rc";

class Style {
    size: int32;
    constructor(size: int32) { this.size = size; }
}

function enlarge(style: mut<Style>): void { style.size += 2; }

export function edit(): void {
    let text = new Rc<Style>(new Style(18));
    enlarge(text.value);
}
```

```errors
enlarge(text.value);
        ^ ACCESS01 This operation changes its value. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.
```

Change an ordinary value before sharing it. If the owners need continuing access to a changing value, use an [atomic cell](atomic.md) or a [mutex](locks.md).

```ts {file="style.ts" call="size()" gives="20"}
import { Rc } from "common:rc";

class Style {
    size: int32;
    constructor(size: int32) { this.size = size; }
}

export function size(): int32 {
    let text = new Style(18);
    text.size += 2;
    const heading = new Rc<Style>(move(text));
    return heading.value.size;
}
```

## Give two counters one stock of tickets

Here each counter owns a handle to the same mutex. `clone` makes the extra handle. No ticket count is copied. Each sale checks the count and changes it under one lock.

```ts {file="tickets.ts" call="left()" gives="2"}
import { Rc } from "common:rc";
import { Mutex } from "common:mutex";

type Stock = Rc<Mutex<int32>>;

class Counter {
    stock: Stock;

    constructor(stock: owned<Stock>) {
        this.stock = move(stock);
    }

    sell(count: int32): boolean {
        let current = this.stock.value.lock();
        if (count <= 0 || count > current.value) {
            return false;
        }
        current.value -= count;
        return true;
    }

    remaining(): int32 {
        let current = this.stock.value.lock();
        return current.value;
    }
}

export function left(): int32 {
    const stock = new Rc<Mutex<int32>>(new Mutex<int32>(12));
    const window = new Counter(stock.clone());
    const phone = new Counter(move(stock));
    window.sell(7);
    phone.sell(3);
    return window.remaining();
}
```

The window sees the sale made by phone. For a display that should stop when both counters close, use a [weak handle](weak.md).
