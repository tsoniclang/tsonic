import assert from "node:assert/strict";
import { test } from "node:test";
import { current } from "./current.mjs";
import { intended } from "./intended.mjs";
import { judge } from "./judge.mjs";
import { readCases } from "./read.mjs";

const cases = new Map((await readCases()).map(({ name, content }) => [name, content]));

test("the differences of 0.2.0 are those of cases that exist", () => {
    assert.deepEqual([...intended.keys()].filter(name => !cases.has(name)), []);
});

test("every case has the outcome that it says", async () => {
    const wrong = [];
    for (const [name, content] of cases) {
        const { result, differences } = await judge(current, content);
        if (result !== "agrees") wrong.push(name + " " + result + " " + differences.join("; "));
    }
    assert.deepEqual(wrong, []);
});
