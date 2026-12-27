import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let client;
before(async () => { client = await compileClient("test/program/publication.tsonic.ts", { roots: ["src/index.ts"] }); });

test("publication distinguishes an external named ast from a function of the language", () => {
    assert.equal(client.externalAllowed(false), true);
    assert.equal(client.externalAllowed(true), false);
});

test("published operands cannot read an evaluation quotation", () => {
    assert.equal(client.publishedOperand(false), true);
    assert.equal(client.publishedOperand(true), false);
});

// Damage a copy after verification. The source and every unmodified copy must publish.
function candidate(source) {
    const project = client.createProject(false);
    client.limitSource(project, 10, 1000000, 100000, 100);
    client.limitAnalysis(project, 128, 100000000, 1000);
    client.limitEvaluation(project, 10000, 128, 100000);
    client.addModule(project, "app", "entry.ts", Buffer.from(source));
    client.addRoot(project, "app", "entry.ts");
    const result = client.checkSource(project);
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.program);
    return result.program;
}

function damage(program, name, change) {
    const copy = structuredClone(program);
    assert.equal(client.valid(copy), true);
    const code = copy.rows.instances.facts.find(row => row.name === name).code;
    change(code.body.rows, code.facts);
    assert.equal(client.valid(copy), false, name);
}

test("P1 requires a value before a lend, read or take even without cleanup", () => {
    const program = candidate(`
        function pair(a: mut<int32>, b: mut<int32>): void { a += 1; b += 2; }
        export function edit(): void { let a = 1; let b = 2; pair(a, b); }
        export function join(c: boolean): int32 { let a = 1; let b = 2; if (c) b = 3; return b; }
        function inc(a: int32): int32 { return a + 1; }
        export function consume(a: int32, b: int32): int32 { return inc(a) + inc(b); }
    `);
    for (const name of ["edit", "join"]) {
        damage(program, name, rows => {
            // Redirect only the initializer. At the join, just one branch now supplies b.
            const [a, b] = rows.places.rows;
            assert.notDeepEqual(a.root, b.root);
            b.root = a.root;
        });
    }
    damage(program, "consume", (rows, facts) => {
        // Use the first temporary again in the second call, keeping its use row in sync.
        const [first, second] = rows.taken.rows;
        const takes = facts.uses.rows.filter(use => use.action.label === "Take");
        assert.deepEqual(takes[1].subject, second);
        rows.taken.rows[1] = first;
        takes[1].subject = first;
    });
});
