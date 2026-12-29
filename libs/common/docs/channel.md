# Bounded channels

Use `channel<T>(capacity)` from `common:threads`. A positive `uint32`
capacity limits the number of accepted items still in the queue. Zero
fails immediately. The result `Channel<T>` has a `sender: Sender<T>`
and a `receiver: Receiver<T>`.

| Operation | Result | When it waits |
| --- | --- | --- |
| `sendAsync<T>(sender, value)` | `Task<void>` | Until there is room. |
| `receiveAsync<T>(receiver)` | `Task<Received<T> \| null>` | Until there is an item or the channel closes. |
| `sender.send(value)` | `void` | Blocks the calling thread while full and open. |
| `receiver.receive()` | `Received<T> \| null` | Blocks the calling thread while empty and open. |

Import the two async functions on the program thread. A worker can
use the blocking methods. JavaScript supports the async path. A wait that would block its only
thread fails. Use the async operations to wait for space or an item.

## Send a null item

```ts
import { channel, sendAsync, receiveAsync } from "common:threads";

export async function main(): Task<void> {
    const jobs = channel<uint32 | null>(1);
    await sendAsync<uint32 | null>(jobs.sender, null);
    jobs.sender.close();

    const item = await receiveAsync<uint32 | null>(jobs.receiver);
    if (item === null || item.value !== null) {
        throw new Error("Expected one null item");
    }
    const end = await receiveAsync<uint32 | null>(jobs.receiver);
    if (end !== null) throw new Error("Expected the end");
}
```

A send takes `owned<T>`. Use `move(job)` for an owned job. A receive
takes the oldest accepted item. `Received<T>` wraps it in a `value`
field, so only the outer `null` marks the end. After ruling out that
end, use `const { value } = move(item)` to take an owned payload.
Competing waiters have no promised order.

## End a transfer

Each direction has one owning end. Move that end or share it through
`Rc` on one thread or `Arc` between threads. A local exchange can carry a value that cannot cross threads.
Moving the queue to another thread still requires safe transfer.

* `sender.close()` stops admission. Receivers can drain accepted items.
* `receiver.close()` stops admission and releases the unread items.
* Dropping an end closes it. Closing again has no effect. Closing wakes
  both sides. A send that has not been accepted fails and releases its input.

Cancelling a pending task removes its wait. An unaccepted input is
released. An accepted item stays in the queue until received or
discarded. A completed receive owns its item.
