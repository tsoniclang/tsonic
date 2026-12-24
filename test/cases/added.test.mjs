import assert from "node:assert/strict";
import { test } from "node:test";
import { added, addedTo, takes, withText, wrong } from "./added.mjs";
import { current } from "./current.mjs";
import { judge } from "./judge.mjs";
import { projectOf, readCases } from "./read.mjs";

// STEP=1 takes all cases, and FIRST other ones.
const step = Number(process.env.STEP ?? 9), first = Number(process.env.FIRST ?? 0);
const cases = (await readCases()).filter(({ content }) => takes(content)).filter((_, at) => at % step === first);

test("a case with a text added has the same outcome", async () => {
    const differ = [], compiler = addedTo(current);
    for (const { name, content } of cases) {
        const { result, differences } = await judge(compiler, content);
        if (result !== "agrees") differ.push(name + " " + differences.join("; "));
    }
    assert.deepEqual(differ, []);
});

test("the added text is read in every accepted case", () => {
    const accepted = cases.filter(({ content }) => content.accepted);
    const left = accepted.filter(({ content }) => {
        const { refused = [] } = current.check(withText(projectOf(content), wrong));
        return refused.length !== 1 || refused[0].code !== "FIELD04" || refused[0].module[1] !== added || refused[0].text === undefined;
    });
    assert.deepEqual(left.map(({ name }) => name), []);
    assert.ok(accepted.length > 0);
});
