# Shared and Weak

A value has one owner. If several parts of a program need to keep the same object alive, and none of them is the obvious owner, use `Shared<T>`.

```ts run example() = 7
import { Shared } from "tsonic/resources";

class Font {
    readonly size: int32;
    constructor(size: int32) { this.size = size; }
}

class Label {
    readonly font: Shared<Font>;
    constructor(font: owned<Shared<Font>>) { this.font = move(font); }
}

export function example(): int32 {
    const font = new Shared<Font>(new Font(7));
    const title = new Label(copy(font));
    const text = new Label(move(font));
    return title.font.value.size;
}
```

- `new Shared<T>(value)` takes the value.
- `copy(shared)` makes another owner of the same object. The object is not copied.
- `shared.value` is the object, for reading.

The object is cleaned up when the last owner ends. A copy of a handle is always written with `copy`, so you can see where the owners are.

## Shared means read only

Through a `Shared`, the object cannot be changed. Otherwise a change could surprise the other owners.

```ts fails ACCESS01
import { Shared } from "tsonic/resources";

class Font {
    size: int32;
    constructor(size: int32) { this.size = size; }
}

function enlarge(font: mut<Font>): void { font.size += 1; }

// ---
export function example(): void {
    let font = new Shared<Font>(new Font(7));
    enlarge(font.value);
}
```

```errors
enlarge(font.value);
        ^ ACCESS01 This operation needs a writable location.
```

If the owners have to change something, put it into an [`Atomic` or a `Mutex`](locks.md). Often it is simpler to have one owner and to pass `mut<T>` to those who change it.

## Weak

A `Weak<T>` refers to an object without keeping it alive.

```ts run [example(false), example(true)] = [7, -1]
import { Shared, Weak, Atomic } from "tsonic/resources";

function read(source: Weak<Atomic<int32>>): int32 {
    const live = source.upgrade();
    if (live === null) return -1;
    return live.value.load();
}

function release(owner: owned<Shared<Atomic<int32>>>): void {}

export function example(finished: boolean): int32 {
    const owner = new Shared<Atomic<int32>>(new Atomic<int32>(7));
    const watcher = owner.weak();
    if (finished) release(move(owner));
    return read(watcher);     // 7, or -1 after the last owner is gone
}
```

`shared.weak()` makes one. `weak.upgrade()` gives a `Shared<T>` if the object still exists, and `null` if not. While you hold the result, the object stays.

## Cycles

Two objects that own each other through `Shared` are never cleaned up. There is no collector that finds them. Let one direction be `Weak`: a parent owns its children, and a child has a `Weak` to its parent.

For trees and graphs there is a simpler way. Keep all nodes in one list and let them refer to each other by position. The list owns everything, and positions are plain numbers.

## Restrictions

- The value must be able to stand alone. A [view](views.md) and a value that [must be finished](finish.md) cannot be shared.
- The value cannot be taken out again.
- `Shared<Cat>` is not a `Shared<Animal>`. Make a `Shared<Animal>` from the start.
