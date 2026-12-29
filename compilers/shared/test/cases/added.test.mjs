import assert from "node:assert/strict";
import { test } from "node:test";
import { added, addedTo, takes, withText, wrong } from "./added.mjs";
import { current } from "./current.mjs";
import { judge } from "./comparison/judge.mjs";
import { projectOf, readCases } from "./read.mjs";

// STEP=1 takes all cases, and FIRST other ones.
const step = Number(process.env.STEP ?? 9),
    first = Number(process.env.FIRST ?? 0);
const cases = (await readCases()).filter(({ content }) => takes(content)).filter((_, at) => at % step === first);

test("a case with a text added has the same outcome", async () => {
    const differ = [],
        compiler = addedTo(current);
    for (const { name, content } of cases) {
        const { result, differences } = await judge(compiler, content);
        if (result !== "agrees") {
            differ.push(name + " " + differences.join("; "));
        }
    }
    assert.deepEqual(differ, []);
});

test("the added text is read in every accepted case", () => {
    const accepted = cases.filter(({ content }) => content.accepted);
    const left = accepted.filter(({ content }) => {
        const { refused = [] } = current.check(withText(projectOf(content), wrong));
        return (
            refused.length !== 1 ||
            refused[0].code !== "FIELD04" ||
            refused[0].module[1] !== added ||
            refused[0].text === undefined
        );
    });
    assert.deepEqual(
        left.map(({ name }) => name),
        [],
    );
    assert.ok(accepted.length > 0);
});

// No case, because the outcomes differ: with a text, the constants that are left run before the last group (part 7, "Independent failures").
test("a text brings the second of two causes to light", async () => {
    const source = [
        "type Id<T> = T;",
        "class Self<F extends typefn<1>> {",
        "    data: F<Self<F>> | null; n: uint32;",
        "    constructor() { this.data = null; this.n = 1; }",
        "}",
        "function t(): uint32 { const l = new Self<Id>(); return l.n; }",
        "export function run(): uint32 { return comptime(t()); }",
        "const bad: uint32 = uint32(1) / uint32(0);",
        'import { typefn, comptime } from "lang:comptime";',
    ];
    const layout = {
        code: "SIG06",
        at: "F<Self<F>> | null",
        start: 60,
        end: 77,
        related: [{ at: "Self", start: 22, end: 26 }],
    };
    const divided = {
        code: "CONST04",
        at: "bad",
        start: 269,
        end: 272,
        actual: "ZeroDivisor",
        related: [{ at: "uint32(1) / uint32(0)", start: 283, end: 304 }],
    };
    for (const [compiler, refused] of [
        [current, [layout]],
        [addedTo(current), [layout, divided]],
    ]) {
        const { differences } = await judge(compiler, { source, library: true, refused });
        assert.deepEqual(differences, []);
    }
});
