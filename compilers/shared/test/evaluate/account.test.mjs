import assert from "node:assert/strict";
import { before, test } from "node:test";
import { Account, load } from "./build.mjs";

before(load);

test("an account gives up to its limits, and nothing after a shortage", () => {
    const kinds = { steps: [3, 3], frames: [0, 1], bytes: [32 + 16 * 2, 64 + 16] };
    for (const [short, [enough, more]] of Object.entries(kinds)) {
        const account = new Account(
            short === "steps" ? 2 : 100,
            short === "frames" ? 1 : 100,
            short === "bytes" ? 64 + 32 + 16 * 2 - 1 : 10_000,
        );
        assert.equal(account.take("body", 0), true);
        assert.deepEqual(account.missing(), ["", 0]);
        assert.equal(
            short === "steps"
                ? account.take("steps", 3)
                : short === "frames"
                  ? account.take("body", 1)
                  : account.take("object", 2),
            false,
            short,
        );
        assert.deepEqual(account.missing(), [short, short === "frames" ? more : enough]);
        const used = account.used();
        assert.deepEqual(used, [0, 1, 64]);
        // Smaller requests, and one that another resource does not have either.
        for (const [what, count] of [
            ["steps", 1],
            ["body", 0],
            ["object", 0],
            ["elements", 0],
            ["trail", 0],
            ["steps", 1000],
            ["object", 1_000_000],
        ]) {
            assert.equal(account.take(what, count), false, short + ", then " + what);
        }
        assert.deepEqual(account.missing(), [short, short === "frames" ? more : enough]);
        assert.deepEqual(account.used(), used);
    }
});

test("a full list of frames does not hide what was missing before", () => {
    const account = new Account(0, 1, 1000);
    account.take("body", 0);
    account.take("steps", 1);
    assert.equal(account.take("body", 0), false);
    assert.deepEqual(account.missing(), ["steps", 1]);
});

test("the largest object that a number of bytes can describe", () => {
    const cells = (2 ** 32 - 1 - 32 - 15) / 16;
    assert.equal(new Account(1, 1, 2 ** 32 - 1).take("object", cells), true);
    assert.equal(new Account(1, 1, 32 + 16 * cells).take("object", cells), true);
    const account = new Account(1, 1, 2 ** 32 - 2);
    assert.equal(account.take("object", cells + 1), false);
    assert.deepEqual(account.missing(), ["bytes", 2 ** 32 - 1]);
});
