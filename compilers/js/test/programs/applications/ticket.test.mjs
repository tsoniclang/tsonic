import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../../build/target.mjs";
import { store } from "../../support/build.mjs";

let api;
before(async () => {
    api = await compileClient("src/index.ts", {
        contracts: target.contracts,
        hostRoots: ["test/program/ownership/ticket.tsonic.ts", "test/program/ownership/ending.tsonic.ts"],
    });
});

function emit(program, names) {
    names = [...names, "handles"];
    const options = api.createOptions(false);
    const choices = api.createChoices();
    api.selectName(choices, 0, "run");
    const { request, issue } = api.prepareJavaScript(program, choices);
    assert.equal(issue, null);
    assert.deepEqual(
        api
            .externals(request)
            .map(row => row.name)
            .sort(),
        [...names].sort(),
    );
    for (const { id, name } of api.externals(request)) {
        api.linkFunction(options, id, "native", api.libraryExport("../ticket.mjs", "named", name));
    }
    const output = api.emitJavaScript(request, options);
    assert.equal(output.internal, null);
    assert.equal(output.diagnostic, null);
    const { project } = output;
    assert.deepEqual(
        project.exports.map(row => row.name),
        ["run"],
    );
    assert.equal(project.files.length, 1);
    return project;
}

const provider = `
    export const events = [];
    export function handles() { return {stop() {}, wake() {}}; }
    export const delivery = Promise.withResolvers();
    export function more() { events.push("more"); return events.length === 1; }
    export function check() {
        events.push("check");
        if (failCheck) throw new Error("bad check");
    }
    export function tick() { events.push("tick"); return delivery.promise; }
    export function record() { events.push("record"); }
`;

// The task is a native promise. There is no caller close at the await.
// The separate generator test covers return() queued behind the outstanding request.
test("the published Ticket program takes the normal, check-error and delivery-error paths", async () => {
    const project = emit(api.ticketAssembly(), ["more", "check", "tick", "record"]);
    // Plain Ticket has an ownership transition and no visible end.
    assert.doesNotMatch(project.files[0].text, /\bnull\s*\(/);
    for (const fault of ["none", "check", "delivery"]) {
        const path = await store(project, {
            "ticket.mjs": "const failCheck = " + (fault === "check") + ";\n" + provider,
        });
        const { events, delivery } = await import(path("../ticket.mjs"));
        const { run } = await import(path(project.exports[0].module));
        const result = run({});
        if (fault === "check") {
            await assert.rejects(result, { message: "bad check" });
            assert.deepEqual(events, ["more", "check", "record"]);
            continue;
        }
        assert.deepEqual(events, ["more", "check", "tick"]);
        if (fault === "delivery") {
            delivery.reject(new Error("bad delivery"));
            await assert.rejects(result, { message: "bad delivery" });
            assert.deepEqual(events, ["more", "check", "tick", "record"]);
        } else {
            delivery.resolve();
            assert.equal(await result, undefined);
            assert.deepEqual(events, ["more", "check", "tick", "more", "record"]);
        }
    }
});

test("the Ticket hook closes an unread sequence once and its failure supersedes check", async () => {
    const project = emit(api.failingTicketAssembly(), ["more", "check", "tick", "record", "endTicket"]);
    assert.doesNotMatch(project.files[0].text, /\bnull\s*\(/);
    for (const fault of ["none", "end", "both"]) {
        const path = await store(project, {
            "ticket.mjs": `
            export const events = [];
    export function handles() { return {stop() {}, wake() {}}; }
            export function more() { events.push("more"); return ${fault === "both"}; }
            export function check() { events.push("check"); throw new Error("bad check"); }
            export function tick() { throw new Error("unexpected tick"); }
            export function record() { events.push("record"); }
            export function endTicket() {
                events.push("endTicket");
                return {
                    [Symbol.iterator]() { return this; },
                    next() { throw new Error("unexpected next"); },
                    return() {
                        events.push("close");
                        if (${fault !== "none"}) throw new Error("bad close");
                        return { value: undefined, done: true };
                    },
                };
            }
        `,
        });
        const { events } = await import(path("../ticket.mjs"));
        const { run } = await import(path(project.exports[0].module));
        const held = { ticket: {} };
        if (fault === "none") {
            assert.equal(await run(held), undefined);
        } else {
            await assert.rejects(run(held), { message: "bad close" });
        }
        const entered = fault === "both" ? ["more", "check"] : ["more"];
        assert.deepEqual(events, [...entered, "record", "endTicket", "close"]);
    }
});
