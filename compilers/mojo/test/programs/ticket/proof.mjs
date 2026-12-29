import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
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

const hook = "record\nendTicket\nE\nend 7\n";
const failed = hook + "failed E_error\n";
const endings = [
    ["empty", "more 0\n" + hook + "returned\n"],
    ["end", "more 0\n" + failed],
    ["check", call + failed],
    ["close", wait + "waiting 1\n" + failed],
];

const hostRoots = ["test/program/ownership/ticket.tsonic.ts", "test/program/ownership/ending.tsonic.ts"];

test("Ticket exposes its failure channel without inventing a catch for its finalizer", async () => {
    const api = await compileClient("test/programs/ticket/readers.tsonic.ts", {
        hostRoots,
        contracts: targetInputs(".").contracts,
    });
    assert.equal(api.effects(api.ticketProgram(), 2), true);
    assert.equal(api.effects(api.failingTicketProgram(), 3), true);
});

async function writer() {
    const { contracts } = targetInputs(".");
    return compileClient("src/index.ts", { hostRoots, contracts });
}

function ticket(api, failing) {
    assert.equal(api.ticketTrace(), true);
    const program = failing ? api.failingTicketProgram() : api.ticketProgram();
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkClass(options, "Ticket", "steps", "Ticket");
    for (const name of ["more", "check", "tick", "record"]) {
        api.linkFunction(options, name, "steps", "", name);
        api.linkNeeds(options, name === "check", name === "tick", name === "more" ? "Counter" : "");
    }
    if (failing) {
        api.linkFunction(options, "endTicket", "steps", "", "endTicket");
        api.linkNeeds(options, false, false, "");
    }
    const { project, diagnostic } = api.emitMojo(program, options);
    assert.equal(diagnostic, null, diagnostic?.message);
    assert.equal(project.manifest.exports.length, 1);
    return project;
}

function client(at, project, held) {
    const entry = project.manifest.exports[0];
    assert.equal(entry.name, "run");
    assert.equal(entry.waits, true);
    for (const { path, text } of project.files) {
        mkdirSync(dirname(join(at, path)), { recursive: true });
        writeFileSync(join(at, path), text);
    }
    const runtime = join(at, "tsonic_runtime");
    mkdirSync(runtime);
    for (const file of readdirSync("runtime", { recursive: true })) {
        if (file.endsWith(".mojo")) {
            copyFileSync(join("runtime", file), join(runtime, basename(file)));
        }
    }
    writeFileSync(join(runtime, "__init__.mojo"), "");
    copyFileSync(join(import.meta.dirname, "steps.mojo"), join(at, "steps.mojo"));
    const source = readFileSync(join(import.meta.dirname, "client.mojo"), "utf8");
    const start = join(at, "client.mojo");
    const imports = `from ${entry.module} import ${entry.symbol} as run\n`;
    const owner = project.manifest.types.find(type => type.name === "HeldTicket");
    assert.equal(!!owner, held);
    const item = held ? `from ${owner.module} import HeldTicket\n` : "";
    const value = held ? "HeldTicket(Ticket(7))" : "Ticket(7)";
    writeFileSync(start, imports + item + source.replace("make_ticket()", value));
    return start;
}

test("checked Ticket runs the finalizer before ending its owner on every exit", async () => {
    const at = scratch("ticket");
    const api = await writer();
    const start = client(at, ticket(api, false), false);
    const failing = scratch("ending");
    const dropping = client(failing, ticket(api, true), true);
    for (const check of [{ flags: ["-O3"] }, memoryCheck()]) {
        verify(start, at, traces, check);
        verify(dropping, failing, endings, check);
    }
});

function verify(start, at, cases, check) {
    const app = buildMojo(start, ["-I", at, ...check.flags]);
    for (const [mode, trace] of cases) {
        const result = limited(app, [mode], {}, check);
        assert.equal(result.code, 0, result.errors);
        assert.equal(result.out, trace, mode);
    }
}
