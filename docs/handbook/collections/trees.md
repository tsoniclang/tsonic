---
title: "Walk a tree"
description: "A tree has a root and a list of children at each node. Make each node own its children when every child has one parent."
spec: ["lld/17-arrays.md", "OWNERSHIP.md", "lld/01-source-to-signatures.md"]
---

## Store a list of children

A catalogue section has a name and zero or more sections inside it. The [list](lists.md) holds its elements in separate storage, so the class can contain a list of its own type. A section without children is called a leaf.

```ts {file="section.ts" call="first()" gives='"Music"'}
class Section {
    name: string;
    children: Section[];

    constructor(name: string) {
        this.name = name;
        this.children = [];
    }
}

export function first(): string {
    let shop = new Section("Shop");
    shop.children.push(new Section("Music"));
    return shop.children[0].name;
}
```

Each new section starts with its own empty list. A fixed field containing another whole section of the same type would require another such field inside it, without end. A list avoids that [size problem](../types/records.md).

## Attach a branch

If a child already has a name in the program, [move](../ownership/ownership.md) it into the parent's list. Each section has only one owner. The compiler refuses a later use through the old variable.

```ts {file="section.ts" refused="LOCAL01"}
class Section {
    children: Section[];
    constructor() { this.children = []; }
}

export function size(): uint32 {
    let parent = new Section();
    let child = new Section();
    parent.children.push(move(child));
    return child.children.len();
}
```

```errors
return child.children.len();
       ^ LOCAL01 This binding may be uninitialized or already consumed.
```

Read the branch through the parent once it belongs to the tree.

```ts {file="section.ts" call="size()" gives="1"}
class Section {
    children: Section[];
    constructor() { this.children = []; }
}

export function size(): uint32 {
    let parent = new Section();
    let child = new Section();
    child.children.push(new Section());
    parent.children.push(move(child));
    return parent.children[0].children.len();
}
```

## Count every item

A [recursive function](../functions/recursion.md) calls itself on a smaller part of the tree. A leaf has no children to visit, so it returns its own stock. At a branch, add the result of each child. The function only reads its input, so each visit leaves the original tree in place.

```ts {file="inventory.ts" call="totalStock()" gives="15"}
import { add } from "common:checked";

class Section {
    stock: int32;
    children: Section[];

    constructor(stock: int32) {
        this.stock = stock;
        this.children = [];
    }
}

function count(section: Section): int32 {
    let total = section.stock;
    for (const child of section.children) {
        total = add(total, count(child));
    }
    return total;
}

export function totalStock(): int32 {
    let shop = new Section(2);
    let books = new Section(3);
    books.children.push(new Section(4));
    shop.children.push(move(books));
    shop.children.push(new Section(6));
    return count(shop);
}
```

## Print paths for the leaves

A visitor can carry a value from the parent down to its children. Here each call adds the current section to a path. Only leaves add a line to the shared result. The [borrow for change](../ownership/ownership.md) passes through one recursive call at a time.

The depth of the tree determines how many calls can be active at once. For data with arbitrary depth, consider a [list used as a stack](editing.md#take-out-a-value). A child shared by several parents calls for a different ownership model, such as [Rc](../concurrency/shared.md).

```ts {file="paths.ts" call="catalogue()" gives='"Shop/Books/Poetry, Shop/Music"'}
class Section {
    name: string;
    children: Section[];

    constructor(name: string) {
        this.name = name;
        this.children = [];
    }
}

function visit(
    node: Section,
    prefix: string,
    result: mut<string[]>
): void {
    const path = prefix + node.name;
    if (node.children.len() === 0) {
        result.push(path);
        return;
    }

    for (const child of node.children) {
        visit(child, path + "/", result);
    }
}

export function catalogue(): string {
    let root = new Section("Shop");
    let books = new Section("Books");
    books.children.push(new Section("Poetry"));
    root.children.push(move(books));
    root.children.push(new Section("Music"));

    let paths: string[] = [];
    visit(root, "", paths);
    return paths.join(", ");
}
```
