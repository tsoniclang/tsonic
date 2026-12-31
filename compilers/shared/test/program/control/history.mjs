import assert from "node:assert/strict";
import { selection } from "../bodies/readings.mjs";

// Only the installation itself can witness an earlier write. Observe
// every other phase, including conversions, without depending on its index.
function histories(body) {
    const result = [];
    for (const row of body.statements) {
        const install = ["store", "update"].includes(row.name) ? row.value.install : null;
        for (const event of row.events) {
            if (install && event.point.phase === install.phase) {
                assert.deepEqual(event.point, install);
                result.push(event.priorWrite);
            } else {
                assert.equal(event.priorWrite, false, row.name);
            }
        }
    }
    for (const row of body.expressions) {
        for (const event of row.events) {
            assert.equal(event.priorWrite, false, row.name);
        }
    }
    return result;
}

export function priorAssignments(compile) {
    const entry = compile(`
        function consume(xs: owned<int32[]>): void {}
        export function first(): void { let xs: int32[]; xs = [1]; }
        export function refill(): void {
            let xs: int32[] = [];
            consume(move(xs));
            xs = [1];
        }
        export function exclusive(q: boolean): void {
            let xs: int32[];
            if (q) { xs = [1]; } else { xs = [2]; }
        }
        export function joined(q: boolean): void {
            let xs: int32[];
            if (q) { xs = [1]; consume(move(xs)); }
            xs = [2];
        }
        export function carried(q: boolean): void {
            let xs: int32[];
            while (q) { xs = [1]; consume(move(xs)); }
        }
        export function fresh(q: boolean): void {
            while (q) { let xs: int32[]; xs = [1]; consume(move(xs)); }
        }
        export function input(xs: owned<int32[]>): void {
            consume(move(xs));
            xs = [];
        }
        export function trivial(): int32 {
            let x: int32;
            x = 1;
            x += 2;
            x = 3;
            return x;
        }
        export function pending(q: boolean): void {
            let xs: int32[];
            try {
                if (q) { xs = [1]; consume(move(xs)); return; }
            } finally { xs = [2]; }
        }
        export function pattern(): void {
            let values: int32[] = [1, 2];
            let [a, b] = move(values);
            a = b;
        }
    `);
    const expected = {
        first: [false],
        refill: [true],
        exclusive: [false, false],
        joined: [false, true],
        carried: [true],
        fresh: [false],
        input: [true],
        trivial: [false, true, true],
        pending: [false, true],
        pattern: [true],
    };
    for (const [name, answers] of Object.entries(expected)) {
        assert.deepEqual(histories(entry(name)), answers, name);
    }
}

export function fieldAssignments(api) {
    const source = `
        function consume(xs: owned<int32[]>): void {}
        class Pair {
            a: int32[];
            b: int32[];
            constructor() {
                this.a = [];
                this.b = [];
                this.a = [];
            }
        }
        function refill(p: owned<Pair>): void {
            consume(move(p.a));
            p.a = [];
        }
        export function run(): void { refill(new Pair()); }
    `;
    const selected = selection(api, { library: true, source }, "run");
    function writes(body) {
        const answers = [];
        for (const ref of api.textStatement(body, body.root).kind.value.children) {
            const statement = api.textStatement(body, ref);
            if (api.variantStatement(statement.kind) === "Store") {
                const point = statement.kind.value.install;
                answers.push(statement.events[point.phase].priorWrite);
            }
        }
        return answers;
    }
    assert.deepEqual(writes(api.textMethod(selected, "constructor", null)), [false, false, true]);
    assert.deepEqual(writes(api.textBody(selected, "refill", null)), [true]);
    const optional = selection(
        api,
        {
            library: true,
            source: `
        class Box {
            saved: int32[] | null;
            constructor() { this.saved = null; }
            fill(this: mut<Box>): void {
                if (this.saved !== null) { return; }
                this.saved = [1];
            }
        }
        function take(value: owned<int32[] | null>): void {}
        function refill(box: owned<Box>): void {
            take(move(box.saved));
            box.saved = [2];
        }
        export function run(): void { let box = new Box(); box.fill(); refill(move(box)); }
    `,
        },
        "run",
    );
    for (const [method, before] of [
        ["fill", true],
        ["refill", false],
    ]) {
        const body = method === "fill" ? api.textMethod(optional, method, null) : api.textBody(optional, method, null);
        const row = body.rows.statements.find(row => api.variantStatement(row.kind) === "Store");
        const { replace, install } = row.kind.value;
        assert.equal(row.events[install.phase].priorWrite, true);
        const key = api.eventAt(row.events[replace.phase], 0).replacement;
        for (const projection of [api.textCleanup, api.textFullCleanup]) {
            assert.equal(projection(body).entries[key.position].install.occupied, before, method);
        }
    }
}
