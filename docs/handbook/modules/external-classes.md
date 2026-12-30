---
title: "Classes from outside the program"
description: "Describe a class supplied by a library. Separate an independent value, a single owner and a handle that can name the same object as another handle."
spec: ["BOUNDARIES.md"]
---

## Leave the implementation outside the declaration

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

An external class describes operations supplied by another language. It cannot set a static constant in its declaration.

```ts {file="printer.ts" refused="SYN06"}
declare class Printer {
    static readonly width: int32 = 80;
}
```

```errors
static readonly width: int32 = 80;
       ^ SYN06 in Class found readonly This is not part of the language here.
```

For a fixed value defined in Tsonic, declare an ordinary [constant](../compile-time/constants.md). For a value that comes from the printer, describe a method, as the next example does with the ticket count.

```ts {file="label.ts" call="fits(70)" gives="true"}
const width: int32 = 80;
export function fits(columns: int32): boolean { return columns <= width; }
```

## Keep a handle to a printer

A handle lets the program call methods on an object the library owns. Here a label printer keeps its last ticket number in a JavaScript object or in a counter shared by the Mojo handles. The Tsonic declaration gives callers the constructor and two methods. It exposes no field.

```ts {file="printer.js.ts" project="tickets" target="js"}
import { Printer as Host } from "./native/printer.js";
import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";
attr(native({ binds: Host, category: "handle", identity: true }), {
    constructor: native({ thread: "program", requires: "nothing" }),
    issue: native({ thread: "program", requires: "nothing" }),
    count: native({ thread: "program", requires: "nothing" })
});
export declare class Printer implements Copy {
    constructor(prefix: string);
    issue(): string;
    count(): int32;
}
```

`Copy` lets a caller bind a second name without writing `clone`. The class rule below gives both names the same identity. That means issuing a ticket through either handle advances the same counter.

## Describe the class and its members

The first argument describes the class. `binds` names the imported class. The second argument maps `constructor` and method names to their contracts. Each member follows the rules for an [external function](external.md).

This printer works on the program thread. Giving the class identity allows `===` to compare two handles. It does not make the object safe to send to another thread.

## Implement the visible methods

The [native file](native-files.md) exports the class. Its methods have the declared names. The object stores its own number. The Tsonic caller reads it by calling `count` each time it needs the current value.

```js {file="src/native/printer.js" project="tickets" target="js"}
export class Printer {
    constructor(prefix) {
        this.prefix = prefix;
        this.last = 0;
    }

    issue() {
        if (this.last === 2147483647) {
            throw new Error("No tickets left");
        }
        this.last += 1;
        return this.prefix + this.last;
    }

    count() {
        return this.last;
    }
}
```

The other targets repeat the declaration with their own import.

```ts {file="printer.mojo.ts" project="tickets" target="mojo"}
import { Printer as Host } from "./printer.mojo";
import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";
attr(native({ binds: Host, category: "handle", identity: true }), {
    constructor: native({ thread: "program", requires: "nothing" }),
    issue: native({ thread: "program", requires: "nothing" }),
    count: native({ thread: "program", requires: "nothing" })
});
export declare class Printer implements Copy {
    constructor(prefix: string);
    issue(): string;
    count(): int32;
}
```

```mojo {file="src/__init__.mojo" project="tickets" target="mojo"}
# Native files of the application.
```

```mojo {file="src/printer.mojo" project="tickets" target="mojo"}
from std.memory import ArcPointer

@fieldwise_init
struct Counter(Movable):
    var prefix: String
    var last: Int32

struct Printer(Copy, Identifiable):
    var state: ArcPointer[Counter]

    def __init__(out self, prefix: String):
        self.state = ArcPointer(Counter(prefix.copy(), 0))

    def __is__(self, other: Self) -> Bool:
        return self.state is other.state

    def issue(self) raises -> String:
        if self.state[].last == 2147483647:
            raise Error("No tickets left")
        self.state[].last += 1
        return self.state[].prefix + String(self.state[].last)

    def count(self) -> Int32:
        return self.state[].last
```

In C# the printer is a reference type. In Rust, cloning a printer
shares its counter. The equality check compares the identity of that
counter, so two printers with the same prefix remain distinct.

```ts {file="printer.csharp.ts" project="tickets" target="csharp"}
import { Printer as Host } from "./printer.cs";
import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";
attr(native({ binds: Host, category: "handle", identity: true }), {
    constructor: native({ thread: "program", requires: "nothing" }),
    issue: native({ thread: "program", requires: "nothing" }),
    count: native({ thread: "program", requires: "nothing" })
});
export declare class Printer implements Copy {
    constructor(prefix: string);
    issue(): string;
    count(): int32;
}
```

```csharp {file="src/printer.cs" project="tickets" target="csharp"}
using System.Globalization;

public sealed class Printer(string prefix)
{
    private int last;

    public string issue()
    {
        if (last == int.MaxValue)
        {
            throw new Exception("No tickets left");
        }
        last++;
        return prefix + last.ToString(CultureInfo.InvariantCulture);
    }

    public int count() => last;
}
```

```ts {file="printer.rust.ts" project="tickets" target="rust"}
import { Printer as Host } from "./printer.rs";
import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";
attr(native({ binds: Host, category: "handle", identity: true }), {
    constructor: native({ thread: "program", requires: "nothing" }),
    issue: native({ thread: "program", requires: "nothing" }),
    count: native({ thread: "program", requires: "nothing" })
});
export declare class Printer implements Copy {
    constructor(prefix: string);
    issue(): string;
    count(): int32;
}
```

```rust {file="src/printer.rs" project="tickets" target="rust"}
use std::cell::Cell;
use std::rc::Rc;

#[derive(Clone)]
pub struct Printer {
    prefix: String,
    last: Rc<Cell<i32>>,
}

impl PartialEq for Printer {
    fn eq(&self, other: &Self) -> bool {
        Rc::ptr_eq(&self.last, &other.last)
    }
}

impl Printer {
    pub fn new(prefix: &str) -> Self {
        Self { prefix: prefix.to_owned(), last: Rc::new(Cell::new(0)) }
    }

    pub fn issue(&self) -> Result<String, String> {
        let n = self.last.get().checked_add(1).ok_or("No tickets left")?;
        self.last.set(n);
        Ok(format!("{}{n}", self.prefix))
    }

    pub fn count(&self) -> i32 { self.last.get() }
}
```

## Check two names for the same printer

A handle declared with `const` keeps pointing to the same printer even as its number changes. Another printer with the same prefix is still a different object.

```ts {file="main.ts" project="tickets"}
import { Printer } from "./printer.ts";

function check(condition: boolean, message: string): void {
    if (!condition) { throw new Error(message); }
}

export function main(): void {
    const front = new Printer("A");
    const desk = front;
    const other = new Printer("A");

    check(front === desk, "Copy lost the printer");
    check(front !== other, "Different printers");

    const first = front.issue();
    const second = desk.issue();
    check(first === "A1", "First ticket");
    check(second === "A2", "Second ticket");

    check(front.count() === 2, "Front total");
    check(desk.count() === 2, "Desk total");
    check(other.count() === 0, "Other total");
}
```

```json {file="tsonic.json" project="tickets"}
{
    "targets": ["js", "mojo", "csharp", "rust"],
    "main": "src/main.ts"
}
```

```sh {project="tickets"}
npx tsonic build
```

For JavaScript, run the generated module.

```sh {project="tickets" target="js"}
node out/js/start.mjs
```

For Mojo, compile the generated source and run the executable.

```sh {project="tickets" target="mojo"}
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

A library can keep the handle in a private field of a class that implements [`Clone`](../ownership/copying.md). The caller then writes `front.clone()` to give another owner access to the same printer.

## Choose the right category

| Category | What a second user receives |
| --- | --- |
| `handle` | A name for a platform object. An identity promise permits comparison. |
| `value` | Independent data. Changing a copy has no effect on the original. |
| `owner` | Ownership by transfer. The platform releases the value or an operation must take it to finish it. |

A handle never lends out its object's storage. It cannot declare `@drop` or `@finish`. To require an explicit close, wrap the handle in an ordinary class with a [finish method](../errors/finish.md).

An external owner describes anything it keeps from the program with private fields. A native value may expose ordinary fields when the target guarantees independent copies. Use the category supported by the target and the implementation. Declaring a JavaScript object to be independent cannot make two references independent.

## Copy a value independently

A value with public fields must remain usable when a copy holds only the fields. See [native values in JavaScript](../javascript/libraries.md#native-values-and-owners). On JavaScript the method is a static function that receives the value.

```ts {file="sample.ts" project="point" call="sample()" gives="9"}
import { Point } from "./point.ts";

export function sample(): int32 {
    const original = new Point(4, 5);
    let other = original;
    other.x = 8;
    return original.sum();
}
```

```ts {file="point.js.ts" project="point" target="js"}
import { Point as Host } from "./native/point.js";
import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";
attr(native({ binds: Host, category: "value" }), {
    constructor: native({ thread: "any", requires: "nothing" }),
    sum: native({
        thread: "any", requires: "nothing",
        receiver: { escapes: "no" }
    })
});
export declare class Point implements Copy {
    x: int32;
    y: int32;
    constructor(x: int32, y: int32);
    sum(): int32;
}
```

```js {file="src/native/point.js" project="point" target="js"}
export class Point {
    constructor(x, y) { this.x = x; this.y = y; }
    static sum(point) { return (point.x + point.y) | 0; }
}
```

Mojo calls an instance method on a struct containing the two fields.

```ts {file="point.mojo.ts" project="point" target="mojo"}
import { Point as Host } from "./point.mojo";
import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";
attr(native({ binds: Host, category: "value" }), {
    constructor: native({ thread: "any", requires: "nothing" }),
    sum: native({
        thread: "any", requires: "nothing",
        receiver: { escapes: "no" }
    })
});
export declare class Point implements Copy {
    x: int32;
    y: int32;
    constructor(x: int32, y: int32);
    sum(): int32;
}
```

```mojo {file="src/__init__.mojo" project="point" target="mojo"}
# Native files of the application.
```

```mojo {file="src/point.mojo" project="point" target="mojo"}
struct Point(ImplicitlyCopyable):
    var x: Int32
    var y: Int32

    def __init__(out self, x: Int32, y: Int32):
        self.x = x
        self.y = y

    def sum(self) -> Int32:
        return self.x + self.y
```

The C# structure and the Rust value both store two independent
coordinates. Copying either value copies both numbers.

```ts {file="point.csharp.ts" project="point" target="csharp"}
import { Point as Host } from "./point.cs";
import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";
attr(native({ binds: Host, category: "value" }), {
    constructor: native({ thread: "any", requires: "nothing" }),
    sum: native({
        thread: "any", requires: "nothing",
        receiver: { escapes: "no" }
    })
});
export declare class Point implements Copy {
    x: int32;
    y: int32;
    constructor(x: int32, y: int32);
    sum(): int32;
}
```

```csharp {file="src/point.cs" project="point" target="csharp"}
public struct Point(int a, int b)
{
    public int x = a;
    public int y = b;

    public readonly int sum() => x + y;
}
```

```ts {file="point.rust.ts" project="point" target="rust"}
import { Point as Host } from "./point.rs";
import { attr, native } from "lang:attributes";
import { Copy } from "lang:capabilities";
attr(native({ binds: Host, category: "value" }), {
    constructor: native({ thread: "any", requires: "nothing" }),
    sum: native({
        thread: "any", requires: "nothing",
        receiver: { escapes: "no" }
    })
});
export declare class Point implements Copy {
    x: int32;
    y: int32;
    constructor(x: int32, y: int32);
    sum(): int32;
}
```

```rust {file="src/point.rs" project="point" target="rust"}
#[derive(Clone, Copy)]
pub struct Point {
    pub x: i32,
    pub y: i32,
}

impl Point {
    pub fn new(x: i32, y: i32) -> Self { Self { x, y } }

    pub fn sum(&self) -> i32 { self.x + self.y }
}
```

Changing `other.x` leaves the sum for `original` at 9. The caller sees the two coordinates as ordinary fields.

## Check who releases a native owner

An owner needs a `release` rule. Check the [target's conventions](../reference/targets.md) before putting a value with automatic cleanup in native storage. Use explicit completion when the caller must finish an operation.
