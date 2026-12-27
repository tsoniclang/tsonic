import assert from "node:assert/strict";
import test from "node:test";
import { adapter, engine } from "../support/adapter.mjs";
import { joined } from "../support/build.mjs";
import { exitCases } from "./exits.mjs";

const root = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const load = name => import(new URL(name + ".mjs", root));
const { compiler } = await load("current");
const { compareCalls } = await load("comparison/compare");
const { runSet } = await load("generated/run");
const api = await engine();
const tool = compiler(api, adapter(api).emit);
const full = process.env.TSONIC_FULL === "1";

// Check the entire batch before handing it back to the shared oracle.
function runAll(rows) {
    const errors = [], first = new Map();
    const indexed = rows.map((row,id) => ({...row,id}));
    const results = joined(indexed, (row,result) => {
        if (result.error) errors.push(row.name + " " + result.error + " in " + result.cwd);
    }, true);
    const answers = indexed.map(({id,name,calls}) => {
        const {answers} = results.get(id);
        if (!answers) return [];
        try {
            if (name.startsWith("forms ")) {
                const seed = name.split(" ")[1];
                assert.equal(answers.length, 1);
                assert.match(answers[0].gives, / live 0$/);
                if (!first.has(seed)) first.set(seed, answers);
                assert.deepEqual(answers, first.get(seed));
            } else {
                errors.push(...compareCalls(calls, answers).map(problem => name + " " + problem));
            }
        } catch (error) { errors.push(name + " " + error.message); }
        return answers;
    });
    if (errors.length) throw Error(errors.join("\n"));
    return answers;
}

const options = {runAll};
const closing = {
    start: 'async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }',
    close: "const t = start();",
    await: () => "",
};
const tasks = {
    modules: { turn: true },
    source: `import { later as none } from "./turn";
async function fail(id: owned<int32>): Task<void> { try { await none(); } finally { throw new Error(\`\${id}\`); } }
async function wait(log: owned<Shared<Log>>, id: owned<int32>, bad: owned<boolean>): Task<void> {
    try { await none(); } finally { note(log, id); if (bad) throw new Error(\`\${id}\`); }
}
class Wait { task: Task<void>; constructor(log: owned<Shared<Log>>, id: int32, bad: boolean) { this.task = wait(move(log), id, bad); } }`,
};

function check(name, action) {
    test(name, async context => context.diagnostic(JSON.stringify(await action())));
}
for (const kind of ["sequence","task"]) {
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
        const sample = chains.filter(({name,outside}) => name === "next" ||
            (outside && ["shared","cell","view","call"].includes(name)));
        return compareChains(tool, full ? chains : sample, options, fixture);
    });
    check("trees " + kind, async () => {
        const { compareTrees } = await load("generated/chains");
        return compareTrees(tool, full ? 24 : 2, options, fixture);
    });
}
check("constants", async () => (await load("generated/constants")).compareConstants(tool, options));
check("unions", async () => (await load("generated/unions")).compareUnions(tool, options));
for (const thread of [false,true]) {
    check(thread ? "thread combinations" : "local combinations", async () =>
        (await load("generated/combinations")).compareCombinations(tool, thread, options));
}
check("exits through finally", async () => (await runSet(tool, exitCases(), options)).counts);
