import assert from "node:assert/strict";
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { compileClient, targetInputs } from "@tsonic/host/build";
import { buildMojo, limited, memoryCheck, scratch } from "../../support/build.mjs";

const call = "more 3\ncheck\n";
const wait = call + "tick\n";
const rounds = wait + "more 2\ncheck\ntick\nmore 1\ncheck\ntick\n";
const end = "record\nend 7\n";
const traces = [
    ["empty", "more 0\n" + end + "returned\n"],
    ["ready", rounds + "more 0\n" + end + "returned\n"],
    ["queued", rounds + "more 0\n" + end + "returned\n"],
    ["check", call + end + "failed check failed\n"],
    ["delivery", wait + end + "failed delivery failed\n"],
    ["close", wait + "waiting 1\n" + end + "closed 0\n"],
];

const hostRoots = ["test/program/ownership/ticket.tsonic.ts", "test/program/ownership/ending.tsonic.ts"];

function readerSource(at) {
    const use = relative(at, "src/layout/raising.js");
    const access = relative(at, "src/emit/slots/access.js");
    return `import type { Program } from "@program/rows/program";
import { Id } from "@base/identity/id";
import { ById, type Choice, type Entry, select, SelectionIssue } from "@program/targets/selection/selection";
import { project, type Retained } from "@program/targets/control/releases";
import { createList, appendRow, rowAt, rowCount } from "@platform/list";
import { type Action, RunEnd } from "@core/bodies/release";
import { Possible, type Start, Suspend } from "@core/bodies/ways";
import { frameValue, frameError } from "@core/bodies/verified";
import type { OperationRow } from "@core/operations/operation";
import type { Verified } from "@core/bodies/verified";
import { type borrow, is, type uint32 } from "@platform/core";
import { following, pauses, readSlot } from "${access}";
import { raises, Handlers } from "${use}";
function stores(code: Verified, expected: uint32): boolean {
    let ends: uint32 = 0;
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const work = code.action(new Id<Action>(i)).work;
        if (is<RunEnd>(work)) ends += 1;
    }
    if (ends !== expected) return false;
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        if (!is<Suspend>(code.start(id).site) || !is<Possible>(code.answer(id))) continue;
        const frame = code.frame(id);
        const child = frame.outstanding;
        const deliveries = frame.deliveries;
        return child !== null && child.position === 4 && is<Possible>(code.answer(frame.close)) &&
            deliveries.count === 2 && code.delivery(code.at(deliveries, 0)).kind.same(frameValue) &&
            code.delivery(code.at(deliveries, 1)).kind.same(frameError);
    }
    return false;
}

export function effects(program: Program, expected: uint32): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selection = select(program, choices);
    if (is<SelectionIssue>(selection) || rowCount(selection.entries) !== 1) return false;
    const body = selection.bodies.instance(rowAt(selection.entries, 0).instance);
    const code: borrow<Verified> = selection.bodies.code(program, body);
    const kept = createList<Retained>();
    const projection = project(program, selection.bodies, body, kept);
    if (!projection.work(new Id<Action>(0))) return false;
    const handlers = new Handlers(code);
    const tick = new Id<OperationRow>(10);
    const wait = new Id<OperationRow>(11);
    const next = following(code, tick);
    if (next === null || !next.same(wait) || pauses(code, tick) || !pauses(code, wait)) return false;
    const uses = code.uses(wait);
    const operand = readSlot(code, code.use(code.at(uses, 0)));
    if (operand === null || operand.position !== 4) return false;
    return stores(code, expected) && raises(code) && code.fails(new Id<OperationRow>(8)) && !code.fails(new Id<OperationRow>(10))
        && code.fails(new Id<OperationRow>(11)) && !handlers.enters(new Id<OperationRow>(0));
}
`;
}

test("Ticket exposes its failure channel without inventing a catch for its finalizer", async () => {
    const at = scratch("effects");
    const root = join(at, "effects.ts");
    writeFileSync(root, readerSource(at));
    const api = await compileClient(relative(process.cwd(), root), { hostRoots });
    assert.equal(api.effects(api.ticketProgram(), 2), true);
    assert.equal(api.effects(api.failingTicketProgram(), 3), true);
});

async function writer() {
    const { contracts } = targetInputs(".");
    return compileClient("src/index.ts", { hostRoots, contracts });
}

function ticket(api) {
    assert.equal(api.ticketTrace(), true);
    const program = api.ticketProgram();
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkClass(options, "Ticket", "steps", "Ticket");
    for (const name of ["more", "check", "tick", "record"]) {
        api.linkFunction(options, name, "steps", "", name);
        api.linkNeeds(options, name === "check", name === "tick", name === "more" ? "Counter" : "");
    }
    const { project, diagnostic } = api.emitMojo(program, options);
    assert.equal(diagnostic, null, diagnostic?.message);
    assert.equal(project.manifest.exports.length, 1);
    return project;
}

function client(at, project) {
    const entry = project.manifest.exports[0];
    assert.equal(entry.name, "run");
    assert.equal(entry.waits, true);
    for (const { path, text } of project.files) {
        mkdirSync(dirname(join(at, path)), { recursive: true });
        writeFileSync(join(at, path), text);
    }
    cpSync("dist/mojo/tsonic_runtime", join(at, "tsonic_runtime"), { recursive: true });
    copyFileSync(join(import.meta.dirname, "steps.mojo"), join(at, "steps.mojo"));
    const source = readFileSync(join(import.meta.dirname, "client.mojo"), "utf8");
    const start = join(at, "client.mojo");
    writeFileSync(start, `from ${entry.module} import ${entry.symbol} as run\n` + source);
    return start;
}

test("checked Ticket runs the finalizer before ending its owner on every exit", async () => {
    const at = scratch("ticket");
    const api = await writer();
    const start = client(at, ticket(api));
    for (const check of [{ flags: ["-O3"] }, memoryCheck()]) {
        const app = buildMojo(start, ["-I", at, ...check.flags]);
        for (const [mode, trace] of traces) {
            const result = limited(app, [mode], {}, check);
            assert.equal(result.code, 0, result.errors);
            assert.equal(result.out, trace, mode);
        }
    }
});
