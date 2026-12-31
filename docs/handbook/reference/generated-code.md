---
title: "Parameters and borrows in the generated code"
description: "What T, mut<T>, borrow<T> and owned<T> become in JavaScript, Mojo, C# and Rust, and when C# keeps a borrow in an object."
spec: ["OWNERSHIP.md", "../../compilers/shared/design/HLD.md"]
---

## Read, change and take

The way a function receives a value is part of its Tsonic signature. Each
target writes it in its own form.

```ts {file="files.ts" call="sizes()" gives='"5 then 7"'}
class File {
    count: int32;
    constructor(count: int32) { this.count = count; }
}

function size(f: File): int32 { return f.count; }
function grow(f: mut<File>): void { f.count += 2; }
function close(f: owned<File>): int32 { return f.count; }

export function sizes(): string {
    let f = new File(5);
    const before = size(f);
    grow(f);
    return `${before} then ${close(move(f))}`;
}
```

| Tsonic | C# | Rust | Mojo | JavaScript |
| --- | --- | --- | --- | --- |
| `f: File` | `in File f` | `f: &File` | `f: File` | `f` |
| `n: int32` | `int n` | `n: i32` | `n: Int32` | `n` |
| `f: mut<File>` | `ref File f` | `f: &mut File` | `mut f: File` | see below |
| `n: mut<int32>` | `ref int n` | `n: &mut i32` | `mut n: Int32` | see below |
| `f: owned<File>` | `File f` | `f: File` | `var f: File` | `f` |

An ordinary class is a `struct` in C#, Rust and Mojo. Hence `in` and `&`
pass its address and copy nothing. A number is passed as a copy when the
function only reads it.

`owned<T>` moves the value. Rust and Mojo know this rule themselves. In C#
and JavaScript the Tsonic compiler checks that the caller does not use the
value again, and the generated code contains no check.

JavaScript has no reference to a variable or a field. A place that can be
replaced is passed as an object and a key. With `red` as a field of `pixel`,
a function that adds one to a `mut<int32>` looks like this.

```js
function raise(base, key) { base[key] = base[key] + 1 | 0; }
raise(pixel, "red");
```

## Return a borrow

```ts {file="head.ts" call="largest()" gives="9"}
class File {
    count: int32;
    constructor(count: int32) { this.count = count; }
}

function larger(a: File, b: File): borrow<File, a | b> {
    if (a.count > b.count) { return a; }
    return b;
}

export function largest(): int32 {
    const first = new File(4);
    const second = new File(9);
    return larger(first, second).count;
}
```

| Result in Tsonic | C# | Rust |
| --- | --- | --- |
| `borrow<File, a>` | `ref readonly File` | `&File` with the lifetime of `a` |
| `mut<int32>` | `ref int` | `&mut i32` |

A local name for a place works the same way in C#. For
`let c: mut<int32> = f.count;` it is `ref int c = ref f.count;`.

## Know when C# uses Loan

A C# `ref` cannot be stored in an ordinary field and cannot stay alive
across `await`. In these cases the generated code uses `Loan<T>` from the
Tsonic runtime.

| Tsonic code | C# form of the borrow |
| --- | --- |
| A parameter, a local name or a returned borrow | `in`, `ref` or `ref readonly` |
| A field of type `borrow<T>` or `mut<T>` | `Loan<T>` |
| A borrow that is still in use after `await` | `Loan<T>` |
| A borrow that an arrow keeps | `Loan<T>` |

```ts {file="view.ts" call="shown()" gives="5"}
class File {
    count: int32;
    constructor(count: int32) { this.count = count; }
}

class View {
    readonly file: borrow<File, file>;
    constructor(file: File) { this.file = file; }
    count(): int32 { return this.file.count; }
}

export function shown(): int32 {
    const f = new File(5);
    const view = new View(f);
    return view.count();
}
```

The field `file` has the type `Loan<File>`. The variable `f` then has to
live where the garbage collector can find it, so the generated code puts it
into one heap object, written as `Loan.Of(new Cell<File>(…))`. A borrow
passed down through calls needs no such object. If a view is made in a loop
that has to be fast, pass the value as a parameter instead.

Rust stores a reference with a lifetime in the field. Mojo stores a
pointer with an origin. JavaScript stores the object.

## See the code of your own program

The generated files are readable text. Run `npx tsonic build` and open the
folder of the target, for example `out/csharp` or `out/rust`. Names that
you wrote keep their spelling. A name that is a keyword of the target gets
the escape of that target, such as `@event` in C# or `r#type` in Rust.
Do not edit these files. The next build replaces them.
