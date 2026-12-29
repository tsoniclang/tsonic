import assert from "node:assert/strict";
import { test } from "node:test";
import { checkReadingSizes } from "./reading-sizes.mjs";

// Synthetic fragments exercise the measurement. Each writer supplies its
// actual emitted copies to the same check in its own output tests.
function examples(target) {
    return Array.from({ length: 14 }, (_, i) => ({
        number: i + 1,
        name: "entry" + i,
        text: "a\r\n\r\nb\r\n",
        span: target === "csharp" && i === 10 ? "11 · visit" : undefined,
    }));
}

for (const target of ["js", "csharp", "rust", "mojo"]) {
    test(target + " uses its design spans, measures LF bytes and permits exactly four times", () => {
        const rows = examples(target);
        rows[3].text = "work\n".repeat(168);
        rows[7].text = ["é".repeat(590), "x".repeat(20)];
        const actual = checkReadingSizes(target, rows, () => {});
        assert.equal(actual[0].lines, 3);
        assert.equal(actual[0].nonblank, 2);
        assert.equal(actual[0].bytes, 5);
        assert.equal(actual[3].source, 42);
        assert.equal(actual[3].factor, 4);
        assert.equal(actual[7].bytes, 1200);
        assert.equal(actual[7].charged, 12);
        assert.equal(actual[7].factor, 4);
        assert.equal(actual[4].source, target === "js" || target === "csharp" ? 9 : 8);
    });
}
test("each reached copy pays for its own helpers and all overages appear in the report", () => {
    const rows = examples("js");
    rows.push({ number: 8, name: "second", text: ["x".repeat(1200), "y"] });
    rows.push({ number: 4, name: "other", text: "x\n".repeat(169) });
    const reports = [];
    assert.throws(() => checkReadingSizes("js", rows, r => reports.push(r)), /exceeds four times/);
    assert.equal(reports.length, 16);
    assert.deepEqual(
        reports.filter(x => x.charged > x.limit).map(x => x.name),
        ["second", "other"],
    );
});
test("a missing reading, empty output or invalid subspan cannot pass", () => {
    const rows = examples("js");
    const run = () => checkReadingSizes("js", rows, () => {});
    rows[4].span = "5 · add";
    assert.equal(run()[4].source, 3);
    rows[4].span = "5 · missing";
    assert.throws(run, /unknown design span/);
    rows[4].span = undefined;
    rows.pop();
    assert.throws(run, /missing readings 14/);
    rows[2].text = "\n  \n";
    assert.throws(run, /missing emitted declaration/);
});
