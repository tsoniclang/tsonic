---
title: "Returning an expected failure"
description: "Represent a missing value with null. Use a union when the caller needs to know why a request failed."
spec: ["lld/04-unions.md", "lld/20-records-and-patterns.md", "lld/08-failure.md"]
---

## Tell the caller there is no result

A parcel might have no delivery date yet. Include `null` in the return type so the caller can handle that case alongside a date.

```ts {file="date.ts" call="[delivery(true), delivery(false)]" gives='["Friday", "Pending"]'}
function scheduled(sent: boolean): string | null {
    return sent ? "Friday" : null;
}

export function delivery(sent: boolean): string {
    return scheduled(sent) ?? "Pending";
}
```

The `??` operator uses the right side only when the left side is `null`. An empty string would stay empty.

## Check the value before using it

A [union](../types/unions.md) such as `int32 | null` describes alternatives. Without a check, the compiler cannot use the result as a number.

```ts {file="stock.ts" refused="BODY02"}
export function cartons(quantity: int32 | null): int32 {
    return quantity;
}
```

```errors
return quantity;
       ^ BODY02 expected int32 found int32 | null The value does not have the type that this place asks for. The value can be null. Test it with === null first, or say with ?? what counts instead.
```

Handle the missing value first. On the remaining path the compiler knows `quantity` is an integer.

```ts {file="stock.ts" call="stock()" gives="3"}
function cartons(quantity: int32 | null): int32 {
    if (quantity === null) { return 0; }
    return quantity / 12;
}

export function stock(): int32 {
    return cartons(36);
}
```

## Give a reason for refusal

An absent quantity could mean that a product code is unknown or that the shelf is empty. Return a [record](../types/records.md) with a reason. Give the two records different fields. `is<Picked>` checks which record arrived. Unlike TypeScript, Tsonic does not use a string literal as a type.

```ts {file="pick.ts" call="[pick(3), pick(12)]" gives='["A4", "Only 5 left"]'}
type Picked = { shelf: string };
type Short = { left: int32 };
type Reply = Picked | Short;

function reserve(wanted: int32): Reply {
    if (wanted > 5) { return { left: 5 }; }
    return { shelf: "A4" };
}

export function pick(wanted: int32): string {
    const reply = reserve(wanted);
    if (is<Picked>(reply)) { return reply.shelf; }
    return `Only ${reply.left} left`;
}
```

An expected refusal is an ordinary return. It does not enter a `catch` block. A separate failure such as an unavailable warehouse service can still [throw an error](throwing.md).

## Keep enough information to try again

A reservation desk can offer fewer seats, ask for a different date or issue a ticket. Give each alternative the fields the next step needs. The `switch` handles each type.

```ts {file="desk.ts" call="[request(0, 2), request(3, 5), request(4, 3)]" gives='["Try another date", "Offer 3", "Booked 3 in row B"]'}
type Closed = { reason: string };
type Offer = { seats: int32 };
type Ticket = { seats: int32, row: string };
type Answer = Closed | Offer | Ticket;

function book(available: int32, wanted: int32): Answer {
    if (available === 0) {
        return { reason: "Try another date" };
    }
    if (available < wanted) {
        return { seats: available };
    }
    return { seats: wanted, row: "B" };
}

export function request(available: int32, wanted: int32): string {
    const answer = book(available, wanted);
    switch (answer) {
        case is<Closed>:
            return answer.reason;
        case is<Offer>:
            return `Offer ${answer.seats}`;
        case is<Ticket>:
            return `Booked ${answer.seats} in row ${answer.row}`;
    }
}
```

The last case can read `row` because only a ticket reaches it. Returning one error string for every refusal would force the desk to read a number back out of text.
