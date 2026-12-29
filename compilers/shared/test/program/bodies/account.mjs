// Shared design, body-examples §4. This fixture is also the size input for the writers.
export const account = `class Account {
    balance: int32;

    constructor() {
        this.balance = 0;
    }

    deposit(this: mut<Account>, amount: int32): void {
        if (amount <= 0) {
            throw new Error("positive deposit required");
        }
        this.balance += amount;
    }
}

function sum(xs: int32[]): int32 {
    let total: int32 = 0;
    for (const x of xs) {
        if (x > 0) {
            total += x;
        }
    }
    return total;
}

function longest(names: string[]): string | null {
    let best: string | null = null;
    for (const name of names) {
        if (best === null || name === "bcd") {
            best = name;
        }
    }
    return best;
}

export function main(): void {
    let account = new Account();
    account.deposit(sum([1, -2, 3]));
    if (account.balance !== 4) {
        throw new Error("balance");
    }
    const result = longest(["a", "bcd", "ef"]);
    if (result === null || result !== "bcd") throw new Error("name");
}
`;
