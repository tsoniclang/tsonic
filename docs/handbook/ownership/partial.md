# Moving part of a value

A field can be moved out of an object. The object then has a hole, and the hole has to be filled before the object is used again or ends.

```ts run example() = 2
class Page {
    number: int32;
    constructor(number: int32) { this.number = number; }
}

class Sheet {
    front: Page;
    back: Page;
    constructor(front: owned<Page>, back: owned<Page>) {
        this.front = move(front);
        this.back = move(back);
    }
}

function turn(sheet: owned<Sheet>): Sheet {
    const front = move(sheet.front);      // front is a hole
    sheet.front = move(sheet.back);       // now back is one
    sheet.back = move(front);             // complete again
    return move(sheet);
}

export function example(): int32 {
    return turn(new Sheet(new Page(1), new Page(2))).front.number;
}
```

```ts fails MOVE02
class Page {
    number: int32;
    constructor(number: int32) { this.number = number; }
}

class Sheet {
    front: Page;
    constructor(front: owned<Page>) { this.front = move(front); }
}

// ---
export function tear(sheet: owned<Sheet>): Sheet {
    const front = move(sheet.front);
    return move(sheet);
}
```

```errors
return move(sheet);
            ^ MOVE02 Restore the moved part before using the containing value or leaving it for cleanup.
```

Nothing is written into the hole for you. There is no `undefined` that you could find there later.

## Only from what you own

The function has to own the object. Through `mut<T>` it only borrows it, and the owner could look at any time.

```ts fails MOVE01
class Page {
    number: int32;
    constructor(number: int32) { this.number = number; }
}

class Sheet {
    front: Page;
    constructor(front: owned<Page>) { this.front = move(front); }
}

// ---
export function take(sheet: mut<Sheet>): Page {
    return move(sheet.front);
}
```

```errors
return move(sheet.front);
            ^ MOVE01 The source does not grant ownership for this move.
```

## Errors in between

If something throws while there is a hole, the object cannot be cleaned up. The compiler sees every call that can throw. Prepare the new value first, and open the hole afterwards.

```ts fails MOVE02
class Page {
    number: int32;
    constructor(number: int32) { this.number = number; }
}

class Sheet {
    front: Page;
    constructor(front: owned<Page>) { this.front = move(front); }
}

function load(number: int32): Page {
    if (number < 0) throw new Error("no such page");
    return new Page(number);
}

// ---
export function change(sheet: owned<Sheet>, number: int32): Sheet {
    const old = move(sheet.front);
    sheet.front = load(number);           // can throw
    return move(sheet);
}
```

```errors
sheet.front = load(number);           // can throw
              ^ MOVE02 Restore the moved part before using the containing value or leaving it for cleanup.
```

Without the first line it is correct. An assignment to a field replaces the old value and cleans it up.

## A field that can be empty

To take something out and leave nothing behind, let the field be `null`.

```ts run example() = 4
class Page {
    number: int32;
    constructor(number: int32) { this.number = number; }
}

class Tray {
    page: Page | null;
    constructor(page: owned<Page>) { this.page = move(page); }
}

function empty(tray: owned<Tray>): Page | null {
    const page = move(tray.page);
    tray.page = null;
    return move(page);
}

export function example(): int32 {
    const page = empty(new Tray(new Page(4)));
    return page === null ? 0 : page.number;
}
```

## Restrictions

- A `readonly` field cannot be moved out.
- An element of an array cannot be moved out.
- A single field move leaves a hole even if you no longer need the object. To consume a whole object at once, use a [pattern](../basics/variables.md#several-names-from-one-value) such as `const { a, b } = move(pair);` where the class allows it.
