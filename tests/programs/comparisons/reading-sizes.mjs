import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const documents = new Map([
    ["js", "readings.md"],
    ["csharp", "readings.md"],
    ["rust", "body-readings.md"],
    ["mojo", "body-readings.md"],
]);

function charge(lines, bytes) {
    return Math.max(lines, Math.ceil(bytes / 100));
}

// Each target owns its example spans. Read the reviewed denominators and
// sketch charges in place so a changed design cannot silently leave a stale
// copy of the table in the test runner.
function design(target) {
    const document = documents.get(target);
    assert.ok(document, "unknown target " + target);
    const path = new URL("../../../compilers/" + target + "/design/hld/" + document, import.meta.url);
    const sections = new Map();
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
        if (!/^\| \d+(?:\. | · )/.test(line)) {
            continue;
        }
        const columns = line
            .split("|")
            .slice(1, -1)
            .map(field => field.trim());
        const span = columns.shift();
        const number = Number.parseInt(span, 10);
        const source = Number.parseInt(columns[0], 10);
        const sketch = Number(columns.at(-2));
        assert.ok(Number.isSafeInteger(source) && source > 0 && Number.isSafeInteger(sketch) && sketch > 0, line);
        if (!sections.has(number)) {
            sections.set(number, new Map());
        }
        const spans = sections.get(number);
        assert.ok(!spans.has(span), "duplicate design span " + span);
        spans.set(span, { source, sketch });
    }
    for (let i = 1; i <= 14; i++) {
        assert.ok(sections.has(i), "missing design reading " + target + " " + i);
    }
    return sections;
}

function measure(text) {
    const parts = Array.isArray(text) ? text : [text];
    let lines = 0,
        nonblank = 0,
        bytes = 0;
    for (const part of parts) {
        assert.equal(typeof part, "string", "expected emitted source");
        const normalized = part.replace(/\r\n?/g, "\n");
        const physical = normalized.split("\n");
        if (physical.at(-1) === "") {
            physical.pop();
        }
        lines += physical.length;
        nonblank += physical.filter(line => line.trim().length > 0).length;
        bytes += Buffer.byteLength(normalized);
    }
    assert.ok(nonblank > 0, "missing emitted declaration");
    return { lines, nonblank, bytes, charged: charge(lines, bytes) };
}

// Pass one row per reached copy, including all exclusive helpers and frames
// in text. A list preserves physical boundaries between fragments. Use span
// for a separately measured subdeclaration. Name identifies the actual copy.
export function checkReadingSizes(target, rows, report = console.log) {
    const sections = design(target);
    const seen = new Set();
    const reports = [];
    const failures = [];
    for (const { number, name, text, span } of rows) {
        const spans = sections.get(number);
        assert.ok(spans, "unknown reading " + number);
        assert.ok(typeof name === "string" && name.trim(), "missing declaration name");
        const label = span ?? spans.keys().next().value;
        if (target === "csharp" && number === 11) {
            assert.ok(span, "specify the C# declaration in reading 11");
        }
        const expected = spans.get(label);
        assert.ok(expected, "unknown design span " + label);
        const { source, sketch } = expected;
        const actual = measure(text);
        const limit = source * 4;
        const result = {
            target,
            number,
            name,
            span: label,
            source,
            sketch,
            ...actual,
            limit,
            difference: actual.charged - sketch,
            factor: Number((actual.charged / source).toFixed(2)),
        };
        seen.add(number);
        reports.push(result);
        report(result);
        if (actual.charged > limit) {
            failures.push(result);
        }
    }
    const missing = [];
    for (let i = 1; i <= 14; i++) {
        if (!seen.has(i)) {
            missing.push(i);
        }
    }
    assert.deepEqual(missing, [], target + " missing readings " + missing.join(", "));
    assert.deepEqual(failures, [], target + " exceeds four times the source length\n" + JSON.stringify(failures));
    return reports;
}
