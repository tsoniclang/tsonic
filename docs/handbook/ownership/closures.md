---
title: "What an arrow holds"
description: "An arrow can refer to names declared outside its body. Each outside place it needs is a capture. A plain arrow borrows its captures."
spec: ["lld/06-closures.md", "OWNERSHIP.md"]
---

## Read from the surrounding function

This arrow uses the local `rate` as well as the input `units`. The arrow together with access to its captured data is a closure.

```ts {file="rate.ts" call='bill()' gives='60'}
export function bill(): int32 {
    let rate = 20;
    const cost = (units: int32) => units * rate;
    return cost(3);
}
```

The borrow begins when the arrow is made. Changing the rate before calling the arrow would conflict with its read.

```ts {file="conflict.ts" refused="LOAN02"}
export function bill(): int32 {
    let rate = 20;
    const cost = (units: int32) => units * rate;
    rate = 25;
    return cost(3);
}
```

```errors
return cost(3);
       ^ LOAN02 This access conflicts with a loan that is still live.
```

Call the arrow before the change, or [give the arrow a copy](move-closures.md).

## Borrow just the field you use

A read of one field leaves a different field available for change. An operation that also uses the whole record would borrow the whole record.

```ts {file="part.ts" call='bill()' gives='80'}
export function bill(): int32 {
    let sale = { units: 3, rate: 20 };
    const cost = (units: int32) => units * sale.rate;
    sale.units++;
    return cost(sale.units);
}
```

## Change a capture

A function that changes a capture needs exclusive access to that capture and to the function itself. Store it in a local `let`. Once the final call ends the outer function can use the total.

```ts {file="sum.ts" call='sum()' gives='15'}
export function sum(): int32 {
    let total = 0;
    let add = (amount: int32): void => { total += amount; };
    add(7);
    add(8);
    return total;
}
```

A `const` local cannot provide the access needed by a changing closure. Nor can that closure be returned, placed in a field or given to a read parameter.

```ts {file="readonly.ts" refused="ARROW02"}
export function sum(): int32 {
    let total = 0;
    const add = (amount: int32): void => { total += amount; };
    add(7);
    return total;
}
```

```errors
const add = (amount: int32): void => { total += amount; };
            ^ ARROW02 The captured value cannot be used with this closure lifetime or access.
```

## Select which function to call

A conditional call checks each choice separately. The fixed price can stay in a `const`. Only the function that changes the running price needs `let`.

```ts {file="choice.ts" call='[quote(false),quote(true)]' gives='[10,11]'}
export function quote(raise: boolean): int32 {
    const fixed = () => 10;
    let rate = 10;
    let increase = () => { rate++; return rate; };
    return (raise ? increase : fixed)();
}
```

## Pass a changing callback

The receiving function needs a `mut` parameter. This lets it invoke the callback without taking ownership of it.

```ts {file="visit.ts" call='sum()' gives='10'}
function visit(items: int32[], take: mut<(n: int32) => void>): void {
    for (const item of items) { take(item); }
}

export function sum(): int32 {
    let total = 0;
    let add = (n: int32): void => { total += n; };
    visit([3, 7], add);
    return total;
}
```

## Test a captured value inside the body

A test outside an arrow may have stopped being true by the time a caller invokes it. Even a `const` for the function cannot carry the earlier test into the arrow body.

```ts {file="outside.ts" refused="FIELD04"}
function discount(coupon: { cents: int32 } | null): int32 {
    if (coupon === null) { return 100; }
    const read = (): int32 => coupon.cents;
    return 100 - read();
}
```

```errors
const read = (): int32 => coupon.cents;
                                 ^ FIELD04 "cents" found { cents: int32 } | null There is no member with this name. The value can be null. Test it with === null first, or say with ?? what counts instead.
```

Test the value inside the arrow to use the narrower type.

```ts {file="coupon.ts" call='price()' gives='75'}
function discount(coupon: { cents: int32 } | null): int32 {
    const read = (): int32 => coupon === null ? 0 : coupon.cents;
    return 100 - read();
}

export function price(): int32 {
    return discount({ cents: 25 });
}
```

## Count late deliveries

The loop below knows how to visit a shipment. The callback keeps the counts for one report. It borrows the deadline for reading and the two totals for changing, then releases all three when the report no longer needs the callback.

```ts {file="late.ts" call="report()" gives='"2 late, 1 on time"'}
type Delivery = { route: string, minutes: int32 };

function each(
    jobs: Delivery[],
    visit: mut<(job: Delivery) => void>
): void {
    for (const job of jobs) { visit(job); }
}

export function report(): string {
    const deadline = 30;
    let late = 0;
    let prompt = 0;
    const jobs: Delivery[] = [
        { route: "Bay", minutes: 33 },
        { route: "Mill", minutes: 24 },
        { route: "Park", minutes: 42 }
    ];
    let tally = (job: Delivery): void => {
        if (job.minutes > deadline) {
            late++;
        }
        else {
            prompt++;
        }
    };
    each(jobs, tally);
    return `${late} late, ${prompt} on time`;
}
```
