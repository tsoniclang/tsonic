# Returning a place

A place is somewhere a value is stored: a variable, a field, or an element of an array. A function can return a place instead of a value.

```ts run example() = 5
class Levels {
    left: int32;
    right: int32;
    constructor(left: int32, right: int32) { this.left = left; this.right = right; }
}

function quieter(levels: mut<Levels>): mut<int32> {
    return levels.left < levels.right ? levels.left : levels.right;
}

export function example(): int32 {
    let levels = new Levels(3, 8);
    let channel: mut<int32> = quieter(levels);
    channel += 2;
    return levels.left;       // 5
}
```

`quieter` decides which field is meant. The caller changes that field, and does not need to know which one it is.

| Result type | The caller gets |
| --- | --- |
| `T` | a value of its own |
| `borrow<T>` | a place to read |
| `mut<T>` | a place to read and change |

## Reading without a copy

A method can give access to a large field without copying it.

```ts run example() = 7
class Address {
    readonly number: int32;
    constructor(number: int32) { this.number = number; }
}

class Person {
    private address: Address;
    constructor(address: owned<Address>) { this.address = move(address); }

    home(): borrow<Address> { return this.address; }
}

export function example(): int32 {
    const person = new Person(new Address(7));
    return person.home().number;
}
```

## The rest is locked

While you use a returned place, its [origin](origins.md) stays borrowed. Here either field of the object could be the one returned. The borrow ends at its last use, which can be before the end of the block.

```ts fails LOAN02
class Levels {
    left: int32;
    right: int32;
    constructor(left: int32, right: int32) { this.left = left; this.right = right; }
}

function quieter(levels: mut<Levels>): mut<int32> {
    return levels.left < levels.right ? levels.left : levels.right;
}

// ---
export function example(): int32 {
    let levels = new Levels(3, 8);
    let channel: mut<int32> = quieter(levels);
    levels.left = 0;
    channel += 2;
    return levels.left;
}
```

```errors
channel += 2;
^ LOAN02 This access conflicts with a loan that is still live.
```

If the two lines are exchanged, the program is correct: `channel` is no longer used when `levels.left` is written.

## Setting the place

The result of a call cannot stand on the left of `=`. The place needs a name first.

```ts fails FIELD06
class Grid {
    cells: int32[];
    constructor() { this.cells = [0, 0]; }
    cell(this: mut<Grid>, i: uint32): mut<int32, this> { return this.cells[i]; }
}

// ---
export function example(grid: mut<Grid>): void {
    grid.cell(1) = 5;
}
```

```errors
grid.cell(1) = 5;
^ FIELD06 The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only. A call cannot be set. Give its place a name, as in let place: mut<T> = …, and set that name.
```

```ts run example() = 5
class Grid {
    cells: int32[];
    constructor() { this.cells = [0, 0]; }
    cell(this: mut<Grid>, i: uint32): mut<int32, this> { return this.cells[i]; }
}

// ---
export function example(): int32 {
    let grid = new Grid();
    let cell: mut<int32> = grid.cell(1);
    cell = 5;
    return grid.cells[1];
}
```

The name stays at this place. `cell = 5` changes the number there, and nothing makes `cell` stand for another place. For a variable with `borrow<T>` an assignment is refused. [Going down a tree](../collections/lists.md#going-down-a-tree) shows what to do instead.

## A place that may be missing

A loan for reading can be `null`. The type is `borrow<T | null>`.

```ts run example() = [7, 0]
class Address { readonly number: int32; constructor(number: int32) { this.number = number; } }

class People {
    private byName: Map<string, Address>;
    constructor() { this.byName = new Map<string, Address>(); }

    add(this: mut<People>, name: string, address: owned<Address>): void { this.byName.set(name, move(address)); }
    find(name: string): borrow<Address | null> { return this.byName.get(name); }
    home(): borrow<Address | null> {
        if (this.byName.has("home")) return this.byName["home"];
        return null;
    }
}

function numberOf(people: People, name: string): int32 {
    const address = people.find(name);
    return address === null ? 0 : address.number;
}

export function example(): int32[] {
    let people = new People();
    people.add("Mira", new Address(7));
    return [numberOf(people, "Mira"), numberOf(people, "Tom")];
}
```

Only `null` itself is lent in this way. Another value that is made in the function is gone when it ends. `people` cannot change while the result is used, also if it is `null`.

`borrow<T> | null` is refused, because a loan is no part of another type.

```ts fails SIG08
class Address { readonly number: int32; constructor(number: int32) { this.number = number; } }

export function first(all: Address[]): borrow<Address, all> | null { return all[0]; }
```

```errors
export function first(all: Address[]): borrow<Address, all> | null { return all[0]; }
                                       ^ SIG08 This access convention is invalid in this position. A loan is no part of another type. If it can be missing, write borrow<V | null>.
```

A place that can be changed is always there. Give the test and the place in two methods, such as `has(name)` and `of(name): mut<Address, this>`.

For a list, a method can give the position as `uint32 | null`. If the value is small, a copy of it can be `null`.

## A place needs an owner that stays

A function cannot return a place in one of its own variables. The variable is gone when the function ends.

```ts fails ORIGIN02
function broken(n: mut<int32>): mut<int32> {
    let local = 5;
    return local;
}

export function example(): void { let n = 1; broken(n); }
```

```errors
return local;
       ^ ORIGIN02 This value may outlive its backing storage or violate the declared origin.
```

The place has to come from a parameter. If there are several, the type says which. See [Origins](origins.md).

## Storing the value

To keep the value and not the place, copy it.

```ts run example() = 3
class Levels {
    left: int32;
    constructor(left: int32) { this.left = left; }
    level(this: mut<Levels>): mut<int32> { return this.left; }
}

export function example(): int32 {
    let levels = new Levels(3);
    const before = copy(levels.level());
    levels.left = 9;
    return before;            // 3
}
```

## Restrictions

- `borrow<T>` and `mut<T>` are not types of their own. They cannot be a type argument, as in `Box<mut<int32>>`. A class with a borrow in a field can be used instead; see [Storing a borrow](views.md).
- A place in a union exists only after a [test](../types/unions.md#changing-the-inside).
- There are no pointers and no address arithmetic.
