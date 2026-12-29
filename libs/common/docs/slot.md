# Slots

Import `slot` and one of `process`, `thread` or `executor` from
`common:threads`. The call `slot<T>(owner, make)` takes an owned
synchronous factory `() => T` and chooses the overload by selector type.
A process slot returns `Arc<T>`. A thread or executor slot returns
`Rc<T>`. Read the content through `handle.value`.

| Selector | Who sees the same value | When the slot releases its share |
| --- | --- | --- |
| `process` | All threads and executors in this process. `T` must be both `Send` and `Sync`. | The process keeps its share until exit. |
| `thread` | All calls on one live native thread, including successive pool jobs. | When that thread exits. Reusing its system number starts a new slot. |
| `executor` | Calls on the program thread for the same executor instance. | After that executor finishes its callbacks and cleanup. |

A thread slot refuses a state whose release can fail or requires an
executor. Use `executor` for that state so cleanup can run before the
executor shuts down.

## Look up a setting twice

```ts
import { slot, process } from "common:threads";

class Limits {
    readonly batch: uint32;
    constructor(batch: uint32) { this.batch = batch; }
}

type Alias = Limits;

export function main(): void {
    const first = slot<Limits>(process, () => new Limits(32));
    const again = slot<Alias>(process, () => new Limits(8));
    if (first.value.batch !== 32 || again.value.batch !== 32) {
        throw new Error("Expected the original batch size");
    }
}
```

Both calls find the same slot. The key consists of the owner and the
complete type, including type arguments. An alias or a second import
keeps that key. Give independent settings distinct classes. A mutable
process setting needs synchronization, for example a `Mutex`.

## Initialization and release

Only one caller initializes an empty slot. Other callers wait and look
again. Recursive initialization of the same key on the initializing
thread fails. If the factory throws, the caller receives the failure
and a later call can try again. A hit releases the unused factory and
its captures without invoking it. A failure during that release leaves
the stored value in place.

Shutdown stops new initializations. Thread and executor owners release their shares in
reverse order of successful initialization. A share you still hold
keeps the value alive.

A target must provide the selected lifetime. For example, JavaScript
reports `JS_PROVIDER` for a process slot across independent isolates.
Use the example on a target with shared process storage.
