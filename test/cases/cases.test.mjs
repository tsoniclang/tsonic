import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { current } from "./current.mjs";
import { intended } from "./intended.mjs";
import { judge } from "./judge.mjs";
import { readCases } from "./read.mjs";

const cases = new Map((await readCases()).map(({ name, content }) => [name, content]));
const agreed = (await readFile(new URL("agreed.txt", import.meta.url), "utf8")).split("\n").filter(Boolean);

test("the lists name only cases that exist, each once and in order", () => {
    assert.deepEqual(agreed.filter(name => !cases.has(name)), []);
    assert.deepEqual(agreed, [...new Set(agreed)].sort());
    assert.deepEqual([...intended.keys()].filter(name => !cases.has(name)), []);
});

test("every case that agreed with the compiler still agrees", async () => {
    const wrong = [];
    for (const name of agreed.filter(name => cases.has(name))) {
        const { result, differences } = await judge(current, cases.get(name));
        if (result !== "agrees") wrong.push(name + " " + result + " " + differences.join("; "));
    }
    assert.deepEqual(wrong, []);
});
