import assert from "node:assert/strict";
import { build } from "../../../cases/current.mjs";
import { followCleanup } from "./selected/cleanup.mjs";
import { projectOf, readFileOfCases } from "../../../cases/read.mjs";
import { flows, scenarios } from "./flow-cases.mjs";
import { execution } from "./execution.mjs";

class Script {
    log = [];
    constructor(runtime, { inputs, requests, ready, deferReady, xs }) {
        this.runtime = runtime;
        this.requests = requests;
        this.ready = ready;
        this.deferReady = deferReady;
        this.inputs = xs ? [xs.slice()] : (inputs ?? []);
    }
    invoke(target, args) {
        const name = this.runtime.names[target.position];
        const result = this.runtime.call(target, args);
        assert.ok("returned" in result);
        if (name === "more" || name === "keep") {
            this.log.push(name + " " + result.returned);
        } else if (name === "f") {
            this.log.push(name + " " + args.join(" "));
        } else {
            this.log.push(name);
        }
        return name === "step" ? { result: result.returned } : result.returned;
    }
    request() {
        if (this.requests === 0) {
            this.log.push("close");
            return false;
        }
        assert.ok(this.requests > 0);
        this.requests--;
        this.log.push("request");
        return true;
    }
    check(index, length) {
        this.log.push("check " + index);
        return index < length;
    }
    complete(result) {
        if (result.closed) {
            this.log.push("closed");
        } else if (result.raised) {
            this.log.push("raise " + result.raised);
        } else {
            this.log.push(result.returned === undefined ? "return" : "return " + result.returned);
        }
        assert.equal(this.requests ?? 0, 0);
        return this.log;
    }
}

export function compareFlow(api, entry) {
    const project = projectOf({ library: true, source: flows[entry], ambient: { app: ["lang:all"] } });
    const { assembly, diagnostics } = api.checkSource(build(api, project));
    assert.deepEqual(diagnostics, []);
    const id = assembly.program.rows.entries.rows.find(row => row.name === entry).instance;
    const proof = execution(api, assembly, null);
    const selected = execution(api, assembly, api.textSelection(assembly, entry));
    for (const { expected, ...scenario } of scenarios.filter(x => x.entry === entry)) {
        const left = new Script(proof, scenario),
            right = new Script(selected, scenario);
        const verified = left.complete(proof.run(id, left));
        const tree = right.complete(selected.run(id, right));
        assert.deepEqual(verified, expected, "proof " + JSON.stringify(scenario));
        assert.deepEqual(tree, expected, "selected " + JSON.stringify(scenario));
    }
}

// Follow both returns through the same finalizer. They share a result slot,
// but the argument left in the caller is different on each path.
export async function compareWaitingReturns(api) {
    const folder = new URL("../../../cases/corpus/", import.meta.url);
    const cases = await readFileOfCases(folder, "failure/results/waiting");
    const { content } = cases.find(row => row.content.name === "replace-during-return");
    const result = api.checkSource(build(api, projectOf(content)));
    assert.deepEqual(result.diagnostics, []);
    const selection = api.textSelection(result.assembly, "run");
    const body = api.textBody(selection, "choose", null);
    const cleanup = api.textCleanup(body);
    const statement = ref => api.textStatement(body, ref);
    const name = id => api.textBinding(body, id.position).name;
    const kind = (row, expected) => {
        assert.equal(api.variantStatement(row.kind), expected);
        return row.kind.value;
    };
    const sequence = ref => kind(statement(ref), "Sequence").children.map(statement);
    const protect = kind(sequence(body.root)[1], "Protected");
    const branches = sequence(protect.body).filter(row => api.variantStatement(row.kind) === "Branch");
    const finalizer = statement(protect.finalizer);
    const { enter, fallthrough, children } = kind(finalizer, "Sequence");
    const start = finalizer.events[enter.phase];
    const finish = finalizer.events[fallthrough.phase];
    const branch = kind(statement(children[0]), "Branch");
    const condition = api.textExpression(body, branch.test.expression);
    const decision = condition.events.find(event => {
        const first = api.eventAt(event, 0);
        return first.yes !== null && first.no !== null;
    });
    assert.ok(decision);
    const shared = [{ point: start.point, representative: 0, indices: [0, 1, 2] }];
    assert.deepEqual(api.nativeGroups(cleanup, start), shared);
    // A return keeps the result while a throw keeps the pending error.
    // The old job has moved and the fresh one is present on all three paths.
    const conditional = ref => api.textBinding(body, ref.position).storage.conditional;
    assert.deepEqual(body.signature.parameters.map(conditional), [false, false, true, true, false, false]);
    const payloads = shared[0].indices.map(i => api.eventAt(start, i).context.waiting[0].pending.payload);
    assert.deepEqual(payloads.map(conditional), [true, true, true]);
    assert.deepEqual(api.nativeGroups(cleanup, decision), [{ ...shared[0], point: decision.point }]);
    assert.equal(finish.resumesWaiting, true);
    const endings = api.nativeGroups(cleanup, finish);
    assert.deepEqual(
        endings,
        [0, 1, 2].map(i => ({ point: finish.point, representative: i, indices: [i] })),
    );
    // A changed destination still distinguishes equal projected entry work.
    const changed = structuredClone(decision);
    const [first, second] = changed.outcomes.value;
    second.yes.value.transfer.arrival = first.no.value.transfer.arrival;
    assert.deepEqual(
        api.nativeGroups(cleanup, changed).map(row => row.indices),
        [[0, 2], [1]],
    );
    const foreign = structuredClone(decision);
    foreign.point.node.value.owner.serial++;
    assert.throws(() => api.nativeGroups(cleanup, foreign), /outside this cleanup projection/);
    const traces = [];
    const results = [];
    for (const test of branches) {
        const returned = statement(test.kind.value.yes);
        const source = kind(returned, "ReturnValue").value;
        const left = returned.events.map(event => api.eventAt(event, 0).left).find(Boolean);
        assert.equal(api.variantOutcome(left), "Path");
        const arrival = left.value.transfer.arrival;
        assert.equal(api.variantArrival(arrival), "FinalizeAt");
        assert.deepEqual(arrival.value.body, protect.finalizer);
        const active = api.eventAt(start, arrival.value.context).context;
        assert.equal(api.eventIndex(start, active), arrival.value.context);
        const wait = active.waiting[0];
        assert.equal(api.variantReason(wait.pending.reason), "ReturnResult");
        results.push(wait.pending.payload);
        const answer = api.eventAt(decision, api.eventIndex(decision, active));
        assert.deepEqual(answer.yes.value.transfer.arrival.value, statement(branch.yes).events[0].point);
        assert.deepEqual(answer.no.value.transfer.arrival.value, statement(branch.no).events[0].point);
        const completed = api.eventAt(finish, api.eventIndex(finish, active)).completed;
        const trace = [name(api.textExpression(body, source.expression).place.root.value)];
        const end = work => {
            trace.push(name(work.value.root.value));
            return null;
        };
        assert.equal(followCleanup(api, cleanup, completed.value.transfer.entry, null, { end }), null);
        traces.push(trace);
    }
    assert.deepEqual(results[0], results[1]);
    assert.deepEqual(traces, [
        ["a", "x", "b"],
        ["b", "x", "a"],
    ]);
}
