import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { checkOperationWrites } from "./target-reads.mjs";

test("only BodyRows.record appends a proof operation", () => {
    const paths = readdirSync(new URL("../../src/", import.meta.url), { recursive: true });
    checkOperationWrites(paths.filter(path => path.endsWith(".ts")));
});

function sample(client, method = "return this.operations.add(row)") {
    checkOperationWrites(
        new Map([
            [
                "core/bodies/body.ts",
                `
            import type { mut } from "../../platform/core.js";
            class Arena {
                count() { return 0 }
                at(i: number) { return i }
                add(i: number) { return i }
                pop() { return 0 }
            }
            export class BodyRows {
                operations: Arena
                constructor() { this.operations = new Arena() }
                record(this: mut<BodyRows>, row: number) { ${method} }
            }
        `,
            ],
            [
                "instances/client.ts",
                `
            import type { BodyRows as Rows } from "../core/bodies/body.js";
            import type { mut } from "../platform/core.js";
            function run(source: mut<Rows>, other: { operations: Set<number> }) {
                const rows = source;
                ${client}
            }
        `,
            ],
        ]),
    );
}

test("reads and writes to other collections named operations remain legal", () => {
    sample("other.operations.add(rows.operations.at(0)); rows.record(rows.operations.count())");
});

test("neither a second append nor an escaping arena can bypass the link", () => {
    sample("");
    for (const expression of [
        "rows.operations.add(1)",
        "rows.operations.pop()",
        "const alias = rows.operations; alias.add(1)",
        "const add = rows.operations.add",
        "take(rows.operations)",
        "rows.operations = source.operations",
        "const { operations: arena } = rows; arena.add(1)",
        'rows["operations"].add(1)',
        "const copy = { ...rows }",
    ]) {
        assert.throws(() => sample(expression), /BodyRows.record/, expression);
    }
    assert.throws(
        () => sample("", "this.operations.add(row); return this.operations.add(row)"),
        /one operation append/,
    );
    assert.throws(() => sample("", "return row"), /one operation append/);
});
