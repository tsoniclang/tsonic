---
title: "Weak handles and cycles"
description: "Keep a way to find a shared value without keeping the value alive. A weak handle tells you when the last owner has gone."
spec: ["RESOURCES.md", "lld/09-concurrency.md"]
---

## Check whether a value still exists

Call `weak()` on a [shared handle](shared.md) to make a `Weak<T>`. It remembers which value to look for. Call `upgrade()` to get a new owner while the value is still alive.

```ts {file="display.ts" call="display()" gives='"Open"'}
function show(watcher: Weak<string>): string {
    const live = watcher.upgrade();
    if (live === null) { return "Closed"; }
    return live.value;
}

export function display(): string {
    const status = new Shared<string>("Open");
    const display = status.weak();
    return show(display);
}
```

The result of `upgrade` is `Shared<T> | null`. Test it before reading `value`. A successful upgrade keeps the object alive until that new handle ends too.

## Notice the end of the last owner

The last strong owner closes the opportunity to upgrade before cleanup begins. An upgrade that races with it either gains ownership in time or gives `null`. A weak handle can outlive the object. Here the function returns only a weak handle. The original owner goes away before its caller tries the upgrade.

```ts {file="session.ts" call="expired()" gives="true"}
function start(): Weak<string> {
    const session = new Shared<string>("reader");
    return session.weak();
}

export function expired(): boolean {
    const watcher = start();
    return watcher.upgrade() === null;
}
```

Upgrading and taking ownership are one step. If a different thread releases the last owner first, the upgrade gives `null`. An upgrade cannot bring a released object back.

## Keep an upgraded value

Here an upgrade takes place before the original owner ends. The result remains available to the caller.

```ts {file="session.ts" call="name()" gives='"reader"'}
function start(): Shared<string> | null {
    const session = new Shared<string>("reader");
    const watcher = session.weak();
    return watcher.upgrade();
}

export function name(): string {
    const session = start();
    return session === null ? "Closed" : session.value;
}
```

## Break a cycle

Two objects that both own the other through `Shared` keep each other alive. Neither can lose its last owner. Tsonic has no collector that breaks these cycles.

Choose the direction of ownership. In a window with a button, the window can own the button and the button can refer back through a weak handle. Here the button can outlive the window too. The button stores only a weak link to the window's title.

```ts {file="window.ts" call="[click(true), click(false)]" gives='["Save report", "Window closed"]'}
class Button {
    target: Weak<string>;

    constructor(target: owned<Weak<string>>) {
        this.target = move(target);
    }

    caption(): string {
        const title = this.target.upgrade();
        if (title === null) {
            return "Window closed";
        }
        return "Save " + title.value;
    }
}

function disconnect(owner: owned<Shared<string>>): void {}

export function click(open: boolean): string {
    const title = new Shared<string>("report");
    const save = new Button(title.weak());

    if (!open) {
        disconnect(move(title));
    }
    return save.caption();
}
```

`disconnect` takes the last owner and releases it on return. The button can report that the window has closed. For a tree that always lives and dies together, a single owner of a list of nodes can also store links as indexes.
