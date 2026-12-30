---
title: "Channels and scoped threads"
description: "Hand values from one thread or task to another in order, and let threads borrow from the function that starts them."
spec: ["RESOURCES.md", "../../libs/common/design/LLD-channels.md"]
---

## Send values through a channel

`channel<T>(capacity)` from `common:threads` makes a queue with two ends. The sender puts values in. The receiver takes them out in the same order. The capacity is the number of values that can wait in the queue and has to be at least one.

```ts {file="orders.ts" call="orders()" gives='"tea, milk, end"'}
import { channel, sendAsync, receiveAsync } from "common:threads";

export async function orders(): Task<string> {
    const { sender, receiver } = channel<string>(2);
    await sendAsync<string>(sender, "tea");
    await sendAsync<string>(sender, "milk");
    sender.close();

    let text = "";
    while (true) {
        const item = await receiveAsync<string>(receiver);
        if (item === null) {
            return text + "end";
        }
        text = text + item.value + ", ";
    }
}
```

A received item is a record with the field `value`. A plain `null` means that the channel is closed and empty, so a channel can also carry values that are `null` themselves. To take an owned value out of the item, write `const { value } = move(item);`.

## Choose between waiting and blocking

| Operation | Result | When it waits |
| --- | --- | --- |
| `sendAsync<T>(sender, value)` | `Task<void>` | Until there is room. Other tasks keep running. |
| `receiveAsync<T>(receiver)` | `Task<Received<T> \| null>` | Until there is a value or the channel closes. Other tasks keep running. |
| `sender.send(value)` | `void` | Blocks the thread while the queue is full. |
| `receiver.receive()` | `Received<T> \| null` | Blocks the thread while the queue is empty. |

Use the two functions with `await` in the program and the two methods in a [thread of its own](threads.md). JavaScript has no second thread that shares the queue. There a method that would block fails, so use the functions.

A send takes over its value. Write `move(job)` for an [owned](../ownership/ownership.md) value with a name.

## Give work to a thread

The thread owns the receiver and ends when the channel is closed and empty.

```ts sketch
import { channel, sendAsync, spawn } from "common:threads";

export async function total(): Task<int32> {
    const { sender, receiver } = channel<int32>(8);
    const worker = spawn<int32>(move((): int32 => {
        let sum: int32 = 0;
        while (true) {
            const item = receiver.receive();
            if (item === null) {
                return sum;
            }
            sum += item.value;
        }
    }));
    for (let n: int32 = 1; n <= 100; n += 1) {
        await sendAsync<int32>(sender, n);
    }
    sender.close();
    return move(worker).join();
}
```

The queue holds eight numbers at most. A program that produces values faster than the thread uses them waits at `sendAsync` and does not fill the memory.

`join` blocks the program thread until the worker returns. When other tasks have to run in the meantime, use [`pooled`](threads.md) and `await` its task.

The values cross to another thread, so their type has to be [`Send`](threads.md#separate-the-input-from-the-work). For several senders share the end through [`Arc`](shared.md).

## Close a channel

- `sender.close()` ends the sending. The receiver still gets what is in the queue, then `null`.
- `receiver.close()` ends the receiving and releases what is still in the queue.
- An end closes by itself when its owner ends. Closing twice has no effect.
- A send to a closed channel throws `Channel closed` and releases its value.

When you end a task that waits for a channel, its wait is removed. A value that was not yet accepted is released with it.

## Let threads borrow

A thread from `spawn` can outlive the function that starts it, so it has to own everything it uses. `scope` waits for all of its threads before it returns. They can borrow.

```ts sketch
import { scope } from "common:threads";

function clear(part: mut<Slice<int32>>): void {
    for (let i: uint32 = 0; i < part.len(); i += 1) {
        part[i] = 0;
    }
}

export function clearAll(data: mut<int32[]>): void {
    let [left, right]: mut<Slice<int32>> = data.split(data.len() / 2);
    scope(group => {
        group.spawn(() => clear(left));
        clear(right);
    });
}
```

[`split`](../collections/split.md) gives two parts that do not overlap. The thread changes the left part while the caller changes the right one. After the call the whole list is free again, and nothing was copied.

- Use `group` only to call `spawn` inside its own body. It cannot be stored, passed on or kept across `await`.
- A thread that only reads a borrow needs a type with `Sync`. One that changes it needs `Send`.
- If a thread fails, `scope` waits for the others and then throws the first failure in the order of starting.

JavaScript has no threads that share memory and refuses the call with `JS_PROVIDER`.
