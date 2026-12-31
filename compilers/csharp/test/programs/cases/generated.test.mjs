import assert from "node:assert/strict";
import test from "node:test";
import { adapter, caseEngine } from "../../support/adapter.mjs";
import { joined } from "../../support/build.mjs";
import { exitCases } from "./exits.mjs";

const root = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const load = name => import(new URL(name + ".mjs", root));
const { compiler } = await load("current");
const { runSet } = await load("generated/run");
const api = await caseEngine();
const tool = compiler(api, adapter(api).emit);
const full = process.env.TSONIC_FULL === "1";

// The shared generator compares the returned observations. The native
// runner sees only arguments and entry points.
function runAll(rows, thread = false) {
    const errors = [];
    const indexed = rows.map((row, id) => ({ ...row, id, thread }));
    const results = joined(
        indexed,
        (row, result) => {
            if (result.error) {
                errors.push(row.name + " " + result.error + " in " + result.cwd);
            }
        },
        true,
    );
    if (errors.length) {
        throw Error(errors.join("\n"));
    }
    return indexed.map(row => results.get(row.id).answers);
}

const options = { runAll };
const closing = {
    start: 'async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }',
    close: "const t = start();",
    await: () => "",
};
const tasks = {
    modules: { turn: true },
    source: `import { later as none } from "./turn";
async function fail(id: owned<int32>): Task<void> { try { await none(); } finally { throw new Error(\`\${id}\`); } }
async function wait(id: owned<int32>, bad: owned<boolean>): Task<void> {
    try { await none(); } finally { record(id); if (bad) throw new Error(\`\${id}\`); }
}
class Wait { task: Task<void>; constructor(id: int32, bad: boolean) { this.task = wait(id, bad); } }`,
};

function check(name, action) {
    test(name, async context => context.diagnostic(JSON.stringify(await action())));
}
for (const kind of ["sequence", "task"]) {
    const fixture = kind === "task" ? tasks : undefined;
    check("forms " + kind, async () => {
        const { compareForms } = await load("generated/forms/programs");
        return compareForms(tool, full ? 37 : 8, options, fixture && closing);
    });
    check("releases " + kind, async () => {
        const { compareReleases } = await load("generated/releases");
        return compareReleases(tool, full ? 80 : 12, options, fixture);
    });
    check("chains " + kind, async () => {
        const { chains, compareChains } = await load("generated/chains");
        const sample = chains.filter(
            ({ name, outside }) => name === "next" || (outside && ["shared", "cell", "view", "call"].includes(name)),
        );
        return compareChains(tool, full ? chains : sample, options, fixture);
    });
    check("trees " + kind, async () => {
        const { compareTrees } = await load("generated/chains");
        return compareTrees(tool, full ? 24 : 2, options, fixture);
    });
}
check("constants", async () => (await load("generated/constants")).compareConstants(tool, options));
check("unions", async () => (await load("generated/unions")).compareUnions(tool, options));
check("immediate clear ends every pending task before the handler", async () =>
    (await load("generated/combinations")).compareImmediateClear(tool, options),
);
check("closing stored tasks distinguishes execution errors from closing failures", async () =>
    (await load("generated/combinations")).compareStoredTasks(tool, options),
);
for (const thread of [false, true]) {
    check(thread ? "thread combinations" : "local combinations", async () =>
        (await load("generated/combinations")).compareCombinations(tool, thread, {
            runAll: rows => runAll(rows, thread),
        }),
    );
}
check("exits through finally", async () => (await runSet(tool, exitCases(), options)).counts);

test("straight runs emit each owner once and deliver the last failing end", async context => {
    for (const count of [10, 20, 40]) {
        const owners = Array.from({ length: count }, (_, i) => `const x${i} = new Item(${i});`);
        const source = `import { record as note, notes, started } from "./boundary";
function* start(n: owned<int32>): Sequence<int32> {
    try { yield 1; } finally {
        if (n === 1) throw new Error("last");
        if (n > 1) throw new Error("other");
    }
}
class Item {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Item>): void {
        note(this.n);
        const part = started(start(this.n));
    }
}
export function run(): int32[] {
    try { ${owners.join("\n")} }
    catch (error) { if (error.message === "last") note(99); }
    return notes();
}`;
        const gives = Array.from({ length: count }, (_, i) => count - 1 - i).concat(99);
        const example = { name: "owners " + count, source, boundary: true, calls: [{ call: "run", gives }] };
        await runSet(tool, [example], {
            runAll(rows) {
                const text = rows[0].output.files.map(file => file.text).join("\n");
                // The finally blocks nest, so the last owner ends first and a later failure replaces an earlier one.
                const calls = [...text.matchAll(/finally\s*\{\s*x(\d+)\.end\(\);\s*\}/g)];
                context.diagnostic(count + " owners, " + calls.length + " hook calls");
                assert.deepEqual(
                    calls.map(match => Number(match[1])),
                    Array.from({ length: count }, (_, i) => count - 1 - i),
                    text
                        .split("\n")
                        .filter(line => line.includes(".end("))
                        .slice(0, 3)
                        .join("\n"),
                );
                return runAll(rows);
            },
        });
    }
});
check("nested finalizer paths preserve releases and errors", async () =>
    (await load("generated/finalizers")).compareFinalizers(tool, options, true),
);
check("strict operands keep their order through each failing prefix", async () =>
    (await load("generated/operand-order")).compareOperandOrder(tool, options),
);
