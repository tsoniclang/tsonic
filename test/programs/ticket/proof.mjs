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

test("Ticket exposes its failure channel without inventing a catch for its finalizer", async () => {
    const at = scratch("effects");
    const root = join(at, "effects.ts");
    const use = relative(at, "src/layout/raising.js");
    const access = relative(at, "src/emit/slots/access.js");
    writeFileSync(root, `import type { Program } from "@program/rows/program";
import { Id } from "@base/identity/id";
import type { OperationRow } from "@core/operations/operation";
import type { Verified } from "@core/bodies/verified";
import type { borrow } from "@platform/core";
import { following, pauses, readSlot } from "${access}";
import { raises, Handlers } from "${use}";
export function effects(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    const handlers = new Handlers(code);
    const tick = new Id<OperationRow>(10);
    const wait = new Id<OperationRow>(11);
    const next = following(code, tick);
    if (next === null || !next.same(wait) || pauses(code, tick) || !pauses(code, wait)) return false;
    const uses = code.uses(wait);
    const operand = readSlot(code, code.use(code.at(uses, 0)));
    if (operand === null || operand.position !== 4) return false;
    return raises(code) && code.fails(new Id<OperationRow>(8)) && !code.fails(new Id<OperationRow>(10))
        && code.fails(new Id<OperationRow>(11)) && !handlers.enters(new Id<OperationRow>(0));
}
`);
    const api = await compileClient(relative(process.cwd(), root), { hostRoots });
    assert.equal(api.effects(api.ticketProgram()), true);
    assert.equal(api.effects(api.failingTicketProgram()), true);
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
