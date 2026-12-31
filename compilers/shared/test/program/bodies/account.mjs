import assert from "node:assert/strict";
import { execution } from "./execution/execution.mjs";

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
        if (x > 0) total += x;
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
    if (result === null || result !== "bcd") {
        throw new Error("name");
    }
}
`;

// The observed comparison on the first name must be the null test alone.
// Each reader gets its own copy, including at the signed upper bound.
const cases = {
    sum: [
        [[], ["exhausted"], 0],
        [
            [1, -2, 3],
            ["observe 1", "greater true", "observe -2", "greater false", "observe 3", "greater true", "exhausted"],
            4,
        ],
        [[2147483646, 1], ["observe 2147483646", "greater true", "observe 1", "greater true", "exhausted"], 2147483647],
    ],
    longest: [
        [[], ["exhausted"], null],
        [
            ["a", "bcd", "ef"],
            [
                "observe a",
                "absent true",
                "observe bcd",
                "absent false",
                "equal true",
                "observe ef",
                "absent false",
                "equal false",
                "exhausted",
            ],
            "bcd",
        ],
        [
            ["z", "longer"],
            ["observe z", "absent true", "observe longer", "absent false", "equal false", "exhausted"],
            "z",
        ],
    ],
};

export function compareAccount(api, assembly, selection, id, name) {
    const proof = execution(api, assembly, null);
    const selected = execution(api, assembly, selection);
    for (const [input, log, returned] of cases[name]) {
        function trace(runtime) {
            const script = { inputs: [input.slice()], log: [], comparisons: true };
            const result = runtime.run(id, script);
            assert.deepEqual(script.inputs, [input], "borrowed list changed");
            return { log: script.log, result };
        }
        const expected = { log, result: { returned } };
        assert.deepEqual(trace(proof), expected, "verified " + name);
        assert.deepEqual(trace(selected), expected, "selected " + name);
    }
    if (name === "sum") {
        // Ordinary overflow is target dependent. Both reference readers
        // must stop at the overflowing update before observing another item.
        for (const runtime of [proof, selected]) {
            const input = [2147483647, 1, 2];
            const script = { inputs: [input.slice()], log: [], comparisons: true };
            assert.throws(() => runtime.run(id, script), {
                code: "ERR_ASSERTION",
                message: /^fixture must not rely on target overflow/,
                actual: 2147483648,
            });
            assert.deepEqual(script.log, ["observe 2147483647", "greater true", "observe 1", "greater true"]);
            assert.deepEqual(script.inputs, [input]);
        }
    }
}
