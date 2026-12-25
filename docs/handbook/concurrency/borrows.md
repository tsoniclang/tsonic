---
title: "Borrows and await"
description: "Take the data you need before waiting. Give a task ownership of an object when it needs to keep the whole object."
spec: ["lld/09-concurrency.md", "lld/03-ownership.md", "RESOURCES.md"]
---

## Read the input before waiting

A [borrow](../ownership/ownership.md) lets a function use data that belongs to someone else. When a task pauses at `await`, its caller can run again. The caller might change or release the data. This price calculation reads a borrowed order too late.

```ts {file="shipping.ts" refused="SUSPEND03"}
class Order {
    total: int32;
    constructor(total: int32) { this.total = total; }
}

async function postage(): Task<int32> { return 6; }

export async function invoice(order: Order): Task<int32> {
    const fee = await postage();
    return order.total + fee;
}
```

```errors
return order.total + fee;
       ^ SUSPEND03 Something that is borrowed or locked here cannot stay so while the function waits. Write owned<T> for this input. Then the function has the value itself while it waits.
```

Read the number before the wait. The task gets its own copy of the total. The order itself can go away.

```ts {file="shipping.ts" call="await bill()" gives="46"}
class Order {
    total: int32;
    constructor(total: int32) { this.total = total; }
}

async function postage(): Task<int32> { return 6; }

async function invoice(order: Order): Task<int32> {
    const sum = order.total;
    const fee = await postage();
    return sum + fee;
}

export async function bill(): Task<int32> {
    return await invoice(new Order(40));
}
```

Even a task like `postage` that already has its answer counts as a wait. An input such as a number or a string that [copies automatically](../ownership/copying.md) already belongs to the task.

## Take the whole order

An `owned` input transfers an object into the task. A local object made inside the task also belongs to it. Neither may carry a hidden borrow from the caller past the wait.

```ts {file="order.ts" call="await bill()" gives="46"}
class Order {
    total: int32;
    constructor(total: int32) { this.total = total; }
}

async function postage(): Task<int32> { return 6; }

async function invoice(order: owned<Order>): Task<int32> {
    const fee = await postage();
    return order.total + fee;
}

export async function bill(): Task<int32> {
    const order = new Order(40);
    return await invoice(move(order));
}
```

## Wait before beginning a change

When adding a value to a running total, wait for it first. `+=` begins changing its destination before it evaluates the right side. Even an ordinary local number cannot stay open for a change while the task waits.

```ts {file="cartons.ts" refused="SUSPEND03"}
async function count(row: int32): Task<int32> { return row * 2; }

export async function cartons(): Task<int32> {
    let sum = 0;
    for (const row of [2, 3]) sum += await count(row);
    return sum;
}
```

```errors
for (const row of [2, 3]) sum += await count(row);
                                 ^ SUSPEND03 Something that is borrowed or locked here cannot stay so while the function waits. Await it in a statement before, and put the result into a const.
```

Save the answer and then add it.

```ts {file="cartons.ts" call="await cartons()" gives="10"}
async function count(row: int32): Task<int32> { return row * 2; }

export async function cartons(): Task<int32> {
    let sum = 0;
    for (const row of [2, 3]) {
        const n = await count(row);
        sum += n;
    }
    return sum;
}
```

In a call the receiver comes before the arguments. The following call already has `fees` for a change when the wait starts.

```ts {file="fees.ts" refused="SUSPEND03"}
async function fee(): Task<int32> { return 6; }

export async function collect(): Task<int32> {
    let fees: int32[] = [];
    fees.add(await fee());
    return fees[0];
}
```

```errors
fees.add(await fee());
         ^ SUSPEND03 Something that is borrowed or locked here cannot stay so while the function waits. Await it in a statement before, and put the result into a const.
```

Finish the wait before taking the list for a change.

```ts {file="fees.ts" call="await collect()" gives="6"}
async function fee(): Task<int32> { return 6; }

export async function collect(): Task<int32> {
    let fees: int32[] = [];
    const next = await fee();
    fees.add(next);
    return fees[0];
}
```

A temporary made right in the call can stay when only this call can reach it and it contains no borrow. The label here is such a temporary.

```ts {file="label.ts" call="await printLabel()" gives='"Carton 4"'}
class Label {
    name: string;
    constructor(name: string) { this.name = name; }
}

function print(label: Label, id: int32): string {
    return `${label.name} ${id}`;
}

async function nextId(): Task<int32> { return 4; }

export async function printLabel(): Task<string> {
    return print(new Label("Carton"), await nextId());
}
```

## Wait inside a loop

A loop over an array, list, string, map or set that the task owns can keep reading it across waits. The source stays put throughout the loop. This includes a direct field of the current item. A borrowed list or slice from the caller lacks that guarantee.

Here a reader owns the whole list of shipments. After each wait it can still read the name of the shipment it is processing.

```ts {file="manifest.ts" call="await manifest()" gives='"Soap 3, Rice 2"'}
class Shipment {
    name: string;
    packs: int32;

    constructor(name: string, packs: int32) {
        this.name = name;
        this.packs = packs;
    }
}

async function count(packs: int32): Task<int32> {
    return packs;
}

async function labels(rows: owned<Shipment[]>): Task<string> {
    let text = "";
    for (const row of rows) {
        const quantity = await count(row.packs);
        if (text !== "") text += ", ";
        text += `${row.name} ${quantity}`;
    }
    return text;
}

export async function manifest(): Task<string> {
    const rows: Shipment[] = [new Shipment("Soap", 3), new Shipment("Rice", 2)];
    return await labels(move(rows));
}
```

The exception belongs to the loop. A borrow stored separately before the loop or obtained through a [lock](locks.md) still has to end before the wait. The same rules apply at [`yield`](sequences.md) and each step of [`for await`](async-sequences.md).
