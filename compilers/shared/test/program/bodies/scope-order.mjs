import assert from "node:assert/strict";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { fileClass } from "./damage.mjs";
import { selectedFlow } from "./selected-flow.mjs";
import { verifiedFlow } from "./verified-flow.mjs";

const visit =
    fileClass +
    `
    export function visit(n: int32): int32 {
        const file = new File(n);
        return file.n;
    }
`;

function checked(api) {
    const project = projectOf({ library: true, source: visit, boundary: true, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, []);
    return result.assembly;
}

// The native boundary requests one item and returns the paused generator.
// Both the hook and the generator run under the chosen walker. The script
// supplies the trivial File constructor and observes the external handoff.
function hookScript(run, n) {
    const log = [];
    const script = {
        log,
        inputs: [n],
        pauseOnOffer: true,

        invoke(name, args) {
            if (name === "constructor") {
                return { fields: args };
            }
            assert.equal(name, "pending");
            log.push("pending");
            return {
                start: () => {
                    let first = true;
                    return run(name, {
                        ...script,
                        inputs: [],
                        receiver: undefined,
                        request() {
                            if (first) {
                                first = false;
                                return true;
                            }
                            return false;
                        },
                    });
                },
            };
        },
        external(id, args) {
            assert.equal(args.length, 1);
            log.push("started");
            const generator = args[0].start();
            assert.equal(typeof generator.close, "function");
            return generator;
        },
        end(value, type, hook) {
            if (value.fields) {
                log.push("end file");
                const result = run("close", { ...script, receiver: value, inputs: [value] }, hook);
                return result.raised ? result : null;
            }
            assert.equal(typeof value.close, "function");
            log.push("end items");
            return value.close();
        },
    };
    return script;
}

export function fileExecution(api, assembly, selection) {
    const { instances, constants } = assembly.program.rows;
    const names = instances.facts.map(x => x.name);
    const literal = id => {
        const v = constants.rows[id.position].value.value;
        return typeof v === "string" ? v : v.bits.word3;
    };
    function run(name, script, hook) {
        if (selection === null) {
            const index = names.indexOf(name);
            assert.ok(index >= 0);
            return verifiedFlow(api, instances.facts[index].code, names, literal, script);
        }
        let body;
        if (hook !== undefined) {
            assert.equal(api.variantTarget(hook), "Instance");
            body = api.textInstance(selection, hook.value);
            assert.equal(body.definition.name, name);
        } else if (name === "close") {
            body = api.textMethod(selection, name, "entry");
        } else {
            body = api.textBody(selection, name, "entry");
        }
        return selectedFlow(api, body, names, literal, script);
    }
    return {
        visit(n) {
            const script = hookScript(run, n);
            const result = run("visit", script);
            return { log: script.log, result };
        },
        end(n, hook) {
            const script = hookScript(run, n);
            return script.end({ fields: [n] }, null, hook);
        },
    };
}

export function compareScope(api, n) {
    const assembly = checked(api);
    const expected =
        n === 2
            ? { log: ["end file", "pending", "started", "offer 1", "end items"], result: { raised: "close" } }
            : { log: ["end file"], result: { returned: n } };
    const verified = fileExecution(api, assembly, null).visit(n);
    assert.deepEqual(verified, expected, "verified scope exit");
    const selection = api.textSelection(assembly, "visit");
    const selected = fileExecution(api, assembly, selection).visit(n);
    assert.deepEqual(selected, expected, "selected scope exit");
}

// Keep the verified return, work and failure answer. Move only its link
// to an otherwise inert phase on the same statement.
export function rejectHiddenEnd(api) {
    const assembly = checked(api);
    assert.equal(api.publicationIssue(assembly), null);
    const facts = api.entryCode(assembly).facts;
    const rows = api.entryStructure(assembly);
    const starts = facts.starts.rows.flatMap((start, i) => {
        const site = start.site.value;
        if (site.way?.label !== "left") {
            return [];
        }
        const route = facts.answers.facts[i].value.route;
        if (!route) {
            return [];
        }
        const first = facts.routes.rows[route.position].first;
        if (!first || !facts.actions.rows[first.position].work.value.step) {
            return [];
        }
        return [site.operation.position];
    });
    assert.equal(starts.length, 1);
    const link = rows.links[starts[0]];
    const point = link.point;
    assert.equal(api.variantOccurrence(point.node), "StatementRef");
    const phases = rows.statements[point.node.value.position].site.phases;
    assert.equal(api.phaseName(phases[point.phase]), "Leave");
    const hidden = phases.findIndex(phase => api.phaseName(phase) === "ProofOnly");
    assert.ok(hidden >= 0);
    rows.links[starts[0]] = { ...link, point: { ...point, phase: hidden } };
    const issue = api.publicationIssue(assembly);
    assert.ok(issue?.site, "published an end on an unnamed phase");
    assert.ok(issue.reason.length > 0);
}
