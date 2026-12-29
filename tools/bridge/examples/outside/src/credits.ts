import { Copy } from "lang:capabilities";
export class Credit implements Copy {
    readonly amount: int64;
    constructor(amount: int64) {
        this.amount = amount;
    }
}

export function issue(amount: int64): Credit {
    return new Credit(amount);
}

export function balance(value: Credit): int64 {
    if (value.amount < 0) {
        throw new Error("Overdrawn credit");
    }
    return value.amount;
}

export function total(values: Slice<Credit>): int64 {
    let sum: int64 = 0;
    for (const value of values) {
        sum += balance(value);
    }
    return sum;
}

export function retire(value: Credit): void {
    if (value.amount < 0) {
        throw new Error("Closed overdrawn credit");
    }
}

export type Letter = { credits: Credit[]; label: string };

export function distribute(n: int64): Letter {
    return { credits: [new Credit(n), new Credit(n + 1)], label: "pair" };
}

export function issuePair(first: int64, second: int64): Credit[2] {
    return [new Credit(first), new Credit(second)];
}

export function maybeIssue(amount: int64): Credit | null {
    if (amount === 0) {
        return null;
    }
    return new Credit(amount);
}
