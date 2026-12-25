# Maps and sets

`Map<K, V>` holds a value for each of its keys. `Set<K>` holds each key once. Both keep the order in which the keys came.

```ts run example() = 71
export function example(): int32 {
    let ages = new Map<string, int32>();
    ages.set("ann", 30);
    ages.set("bob", 40);
    ages["ann"] = 31;
    return ages["ann"] + ages["bob"];
}
```

A key is a `string`, a `boolean` or an integer. A value must be one that the map can release [on its own](#owner-and-release).

```ts fails MAP01
export function example(weights: Map<float64, string>): void {}
```

```errors
export function example(weights: Map<float64, string>): void {}
                                     ^ MAP01 A key is a string, a boolean or an integer.
```

## Operations

| Written | Meaning |
| --- | --- |
| `m.count` | the number of entries, a `uint32` |
| `m.has(k)` | whether there is an entry with this key |
| `m[k]` | the value of the key. A key that is not there throws. |
| `m.get(k)` | the value, or `null`. A value that is [copied without `copy`](../ownership/copying.md) is a copy, and another one is lent for reading. |
| `m.set(k, value)` | adds an entry, or replaces its value |
| `m.replace(k, value)` | the same, and gives the old value or `null` |
| `m.remove(k)` | takes the entry out and gives its value or `null` |
| `m.clear()` | removes all entries |
| `m.reserve(n)` | asks for room for `n` entries in all, without changing the count |

`m[k] = value` changes a value that is there. Only `set` and `replace` add an entry.

A set has `count`, `has`, `clear` and `reserve` too. `s.add(k)` gives `true` if the key is new, and `s.remove(k)` gives `true` if it was there. The [capacity rules for lists](lists.md#operations) apply to both collections. On JavaScript `reserve` evaluates `n` and leaves the storage to JavaScript.

`get`, `replace` and `remove` are not there for values that can be `null`, because the result would not say whether there was an entry.

`m.set(k, (m.get(k) ?? 0) + 1)` counts. [Inside one statement](../ownership/ownership.md#inside-one-statement) says when an input can read the map that the call changes.

## Values that are not copied

`get` lends the value for reading, or gives `null`. The map cannot change while the result is used, also if it is `null`.

```ts run example() = [2, 0]
function lines(groups: Map<string, string[]>, name: string): uint32 {
    const group = groups.get(name);
    return group === null ? 0 : group.count;
}

export function example(): uint32[] {
    let groups = new Map<string, string[]>();
    groups.set("a", ["one", "two"]);
    return [lines(groups, "a"), lines(groups, "b")];
}
```

To change a value, test with `has`, and then use the place `m[k]`. It can be read, changed and lent.

```ts run example() = 3
export function example(): uint32 {
    let groups = new Map<string, string[]>();
    if (!groups.has("a")) groups.set("a", []);
    groups["a"].add("one");
    groups["a"].add("two");
    const group: borrow<string[]> = groups["a"];
    return group.count + groups.count;
}
```

The map cannot change while a value is lent.

```ts fails LOAN02
export function example(groups: mut<Map<string, string[]>>): uint32 {
    const group: borrow<string[]> = groups["a"];
    groups.remove("b");
    return group.count;
}
```

```errors
return group.count;
       ^ LOAN02 This access conflicts with a loan that is still live.
```

## Loops

A loop over a map has `entry.key` and `entry.value`. Both are lent for reading, and the name `entry` has no other use. A loop over a set gives the keys.

```ts run example() = "ann 31, bob 40, "
export function example(): string {
    let ages = new Map<string, int32>();
    ages.set("ann", 30);
    ages.set("bob", 40);
    ages.set("ann", 31);
    let text = "";
    for (const entry of ages) text += `${entry.key} ${entry.value}, `;
    return text;
}
```

A [pattern](../basics/variables.md#several-names-from-one-value) in the head of the loop gives the two parts names. One of them can be left out.

```ts run example() = "ann 30, bob 40, "
export function example(): string {
    let ages = new Map<string, int32>();
    ages.set("ann", 30);
    ages.set("bob", 40);
    let text = "";
    for (const { key: name, value } of ages) text += `${name} ${value}, `;
    return text;
}
```

A new value for a key does not change its place in the order. A key that was removed and comes again is the last one.

```ts fails MAP02
function show(age: int32): void {}

export function example(ages: Map<string, int32>): void {
    for (const entry of ages) show(entry);
}
```

```errors
for (const entry of ages) show(entry);
                               ^ MAP02 Write `.key` or `.value` after the name of an entry.
```

## Owner and release

A map and a set have one owner, as a [list](lists.md) has. They are moved or lent, and never copied.

`set` releases the old value of the key. `clear` and the end of the map release the values from the last to the first. Values that must be [finished](../failure/finish.md) cannot be in a map.

The result of `comptime` cannot be a map or a set. A function that runs in the compiler can use both.
