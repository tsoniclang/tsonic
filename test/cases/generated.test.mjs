import test from "node:test";
import { engine, shared } from "../support/adapter.mjs";
import { runAll } from "../support/join.mjs";

const { runSet } = await shared("generated/run.mjs");
const { sequences: sequenceForms } = await shared("generated/forms/values.mjs");
const taskForms = {
    boundary: false,
    start: "async function start(): Task<void> { try { await none(); } finally { throw new Error(\"x\"); } }",
    close: "const t = start();",
    await: sequenceForms.await,
};
const { compareForms } = await shared("generated/forms/programs.mjs");
const { base, sequences, hash, compareReleases } = await shared("generated/releases.mjs");
const { chains, compareChains, compareTrees } = await shared("generated/chains.mjs");
const { compareConstants } = await shared("generated/constants.mjs");
const { compareUnions } = await shared("generated/unions.mjs");
const { compareCombinations } = await shared("generated/combinations.mjs");
const full = process.env.TSONIC_FULL === "1";

const tasks = {
    modules: { turn: true },
    source: `import { later as none } from "./turn";
async function fail(id: owned<int32>): Task<void> { try { await none(); } finally { throw new Error(\`\${id}\`); } }
async function wait(log: owned<Shared<Log>>, id: owned<int32>, bad: owned<boolean>): Task<void> {
    try { await none(); } finally { note(log, id); if (bad) throw new Error(\`\${id}\`); }
}
class Wait { task: Task<void>; constructor(log: owned<Shared<Log>>, id: int32, bad: boolean) { this.task = wait(move(log), id, bad); } }`,
};

// The failing release cancels the jump. The outer owner must still be
// live at the catch, and is released once after the continuation.
function resumed(jump, nested, mode) {
    const task = mode === "task", generator = mode === "generator";
    const action = jump === "return" ? "return 3;" : jump + ";";
    const inner = `try { const bad = new Hook(copy(log), 2, true); if (go) ${action} } finally { note(log, 5); }`;
    const body = nested ? `try { ${inner} } finally { note(log, 7); }` : inner;
    const caught = `try { ${body} } catch (error) { note(log, 6); }`;
    const declaration = task ? "async function" : generator ? "function*" : "function";
    const type = task ? "Task<int32>" : generator ? "Sequence<int32>" : "int32";
    const invoke = generator ? "for (const item of work(copy(log), true)) note(log, item);" :
        `const value = ${task ? "await " : ""}work(copy(log), true); note(log, value);`;
    const source = `${base(sequences)}
${declaration} work(log: owned<Shared<Log>>, go: owned<boolean>): ${type} {
    const outer = new Hook(copy(log), 1, false);
    ${generator ? "yield 4;" : ""}
    ${jump === "return" ? caught : `for (let i: int32 = 0; i < 1; i += 1) { ${caught} }`}
    ${generator ? "" : "return 8;"}
}
export ${task ? "async " : ""}function run(): ${task ? "Task<int32>" : "int32"} {
    const log = new Shared<Log>(new Log());
    ${invoke}
    return log.value.n.load();
}`;
    const order = [...(generator ? [4] : []), 2, 5, ...(nested ? [7] : []), 6, 1, ...(generator ? [] : [8])];
    return { name: [mode, jump, nested].join("-"), source, boundary: true,
        calls: [{ call: "run", gives: hash(order.map(id => ({ id }))) }] };
}

test("failed cleanup through finally stops before the owner outside the catch", async () => {
    const cases = [];
    for (const nested of [false, true]) {
        for (const mode of ["sync", "task", "generator"]) {
            for (const jump of ["return", "break", "continue"]) {
                if (mode !== "generator" || jump !== "return") cases.push(resumed(jump, nested, mode));
            }
        }
    }
    await runSet(engine(), cases, { runAll });
});

for (const [name, fixture] of [["sequence", sequences], ["task", tasks]]) {
    test("generic and written forms with and without guards " + name, async context => {
        context.diagnostic(JSON.stringify(await compareForms(engine(), full ? 37 : 8, { runAll }, fixture === tasks ? taskForms : sequenceForms)));
    });
    test("nested releases and last failure " + name, async context => {
        context.diagnostic(JSON.stringify(await compareReleases(engine(), full ? 80 : 12, { runAll }, fixture)));
    });
    test("release trees " + name, async context => {
        context.diagnostic(JSON.stringify(await compareTrees(engine(), full ? 24 : 2, { runAll }, fixture)));
    });
    test("release chains " + name, async context => {
        const selected = chains.filter(({ name, outside }) => full || name === "next" ||
            (outside && ["shared", "cell", "view", "call"].includes(name)));
        context.diagnostic(JSON.stringify(await compareChains(engine(), selected, { runAll }, fixture)));
    });
}
for (const [name, compare] of [["constants", compareConstants], ["unions", compareUnions]]) {
    test("generated " + name, async context => context.diagnostic(JSON.stringify(await compare(engine(), { runAll }))));
}
for (const thread of [false, true]) {
    test("holder combinations, thread = " + thread, async context => {
        context.diagnostic(JSON.stringify(await compareCombinations(engine(), thread, { runAll })));
    });
}
