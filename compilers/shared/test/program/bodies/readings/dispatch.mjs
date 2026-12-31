import assert from "node:assert/strict";
import { checked, selection } from "../readings.mjs";

function convertedSuppliers(api) {
    const source = `
        type Mobile = (() => int32) & Send;
        type Job = once<() => int32> & Send;
        function number(): int32 { return 42; }
        function fire(job: owned<once<() => int32>>): int32 { return job(); }
        function receive(job: owned<Job>): int32 { return fire(move(job)); }
        function begin(f: owned<Mobile>): int32 { return receive(move(f)); }
        function unrelated(): int32 { return 21; }
        export function run(): int32 { const f: Mobile = number; return begin(move(f)); }
        export function other(): int32 { return fire(unrelated); }
    `;
    const assembly = checked(api, { library: true, source });
    const selected = api.textSelection(assembly, "run");
    const types = ["begin", "receive", "fire"].map(name => {
        const body = api.textBody(selected, name, null);
        return api.textBinding(body, body.signature.parameters[0].position).type.position;
    });
    const [begin, receive, fire] = types;
    assert.equal(new Set(types).size, 3);
    const pairs = api.callablePairs(selected);
    assert.equal(pairs.length, 4);
    assert.equal(pairs[pairs.indexOf(begin) + 1], receive);
    assert.ok(pairs.some((from, i) => i % 2 === 0 && from === receive && pairs[i + 1] === fire));
    const links = api.callableLinks(selected).filter(link => link !== null);
    assert.deepEqual(links.map(link => link.type.position).sort(), [...types].sort());
    assert.deepEqual(
        links.map(link => api.supplierName(assembly, selected, link)),
        ["number", "number", "number"],
    );
}

export function callablePairs(api) {
    convertedSuppliers(api);
    const source = `
        function use(f: () => int32): int32 { return f(); }
        function flag(f: () => boolean): boolean { return f(); }
        export function run(f: (() => int32) & Send): int32 { return use(f) + use(f); }
        export function other(f: (() => boolean) & Send): boolean { return flag(f); }
        export function ordinary(f: () => int32): int32 { return use(f); }
    `;
    for (const [root, target] of [
        ["run", "use"],
        ["other", "flag"],
        ["ordinary", "use"],
    ]) {
        const selected = selection(api, { library: true, source }, root);
        function parameter(name) {
            const body = api.textBody(selected, name, null);
            return api.textBinding(body, body.signature.parameters[0].position).type.position;
        }
        const expected = root === "ordinary" ? [] : [parameter(root), parameter(target)];
        assert.deepEqual(api.callablePairs(selected), expected, root);
        assert.deepEqual(api.interfacePairs(selected), [], root);
    }
}

export function interfacePairs(api) {
    for (const method of [false, true]) {
        const text = `
            interface View { ${method ? "size(): int32;" : ""} }
            class Item implements View { ${method ? "size(): int32 { return 5; }" : ""} }
            function read(v: owned<View>): int32 { return ${method ? "v.size()" : "5"}; }
            export function run(): int32 {
                const item: View & Send = new Item();
                return read(move(item));
            }
        `;
        const selected = selection(api, { library: true, source: text }, "run");
        const [from, to] = api.interfacePairs(selected);
        assert.notEqual(from, to);
        const links = api.deliveryLinks(selected);
        assert.deepEqual(links, [links[0], from, links[0], to]);
        assert.equal(api.callableLinks(selected).filter(link => link === null).length, method ? 2 : 0);
    }
    const source = `
        interface Shape { area(): int32; }
        type Mobile = Shape & Send;
        export function erase(x: owned<Mobile>, a: boolean): Shape { if (a) return move(x); return move(x); }
        export function ordinary(x: owned<Shape>): Shape { return move(x); }
    `;
    for (const root of ["erase", "ordinary"]) {
        const selected = selection(api, { library: true, source }, root);
        const body = api.textBody(selected, root, null);
        const from = api.textBinding(body, body.signature.parameters[0].position).type.position;
        const to = body.signature.result.type.position;
        assert.equal(from === to, root === "ordinary");
        assert.deepEqual(api.interfacePairs(selected), root === "ordinary" ? [] : [from, to], root);
        assert.deepEqual(api.callablePairs(selected), [], root);
    }
}

export function closureUses(api) {
    const fn = "const f = (n: int32): int32 => n + 1;";
    const bump = "let n: int32 = 0; let bump = (): void => { n += 1; }; bump(); bump(); return n;";
    for (const [code, names] of [
        [bump, ["bump"]],
        [fn + "return f(f(1));", ["f"]],
        [fn + "return 1;", []],
        [fn + "return f(1) + use(f);", []],
        [fn + "const alias = move(f); return alias(1);", []],
        [fn + "const g = (): int32 => f(1); return g();", ["g"]],
    ]) {
        const source = `
            function use(action: (n: int32) => int32): int32 { return action(1); }
            export function run(): int32 { ${code} }
        `;
        const assembly = checked(api, { library: true, source });
        const selected = api.textSelection(assembly, "run");
        const body = api.textBody(selected, "run", null);
        const direct = body.bindings.filter(binding => binding.storage.directCallOnly);
        assert.deepEqual(
            direct.map(binding => binding.name),
            names,
            code,
        );
    }
}

export function callableStorage(api) {
    const captures = checked(api, {
        library: true,
        source: `
            type Poll = () => int32;
            function stable(): int32 { return 7; }
            class Wrapped {
                readonly invoke: origins<Poll, f>;
                constructor(f: owned<Poll>) { this.invoke = move(f); }
            }
            function keep(f: owned<Poll>): int32 {
                const wrapped = new Wrapped(move((): int32 => f()));
                return wrapped.invoke();
            }
            function forward(g: owned<Poll>): int32 {
                return keep(move((): int32 => g()));
            }
            export function closed(): int32 { return forward(stable); }
            export function ownedValue(n: int32): int32 { return forward(move((): int32 => n)); }
            export function borrowed(n: int32): int32 { return forward((): int32 => n); }
            export function outside(next: owned<Poll>): int32 { return forward(move(next)); }
            export function mixed(n: int32): int32 { return forward(stable) + forward((): int32 => n); }
        `,
    });
    for (const root of ["closed", "ownedValue", "borrowed", "outside", "mixed"]) {
        const selection = api.textSelection(captures, root);
        const independent = root === "closed" || root === "ownedValue";
        assert.equal(api.independentMember(captures, selection, "Wrapped", 0), independent, root);
        assert.equal(api.independentFormal(selection, "keep", 0), independent, root);
    }
    const records = checked(api, {
        library: true,
        source: `
            type Poll = () => int32;
            type Row = { key: int32; saved: Poll };
            type Other = { observed: Poll };
            function stable(): int32 { return 7; }
            function update(row: mut<Row>, next: owned<Poll>): void {
                row.saved = move(next);
            }
            function inspect(f: mut<Poll>): int32 { return f(); }
            export function run(n: int32): int32 {
                let row: Row = { key: 1, saved: stable };
                const other: Other = { observed: () => n };
                update(row, stable);
                return row.saved() + other.observed();
            }
            export function escape(): int32 {
                let row: Row = { key: 2, saved: stable };
                return inspect(row.saved);
            }
            export function change(next: owned<Poll>): int32 {
                let row: Row = { key: 3, saved: stable };
                update(row, move(next));
                return row.saved();
            }
            export function outside(row: owned<Row>): int32 { return row.saved(); }
        `,
    });
    const run = api.textSelection(records, "run");
    assert.equal(api.independentMember(records, run, "saved", 1), true);
    assert.equal(api.independentMember(records, run, "observed", 0), false);
    for (const root of ["escape", "change", "outside"]) {
        const selected = api.textSelection(records, root);
        assert.equal(api.independentMember(records, selected, "saved", 1), false, root);
    }
    for (const forward of [false, true]) {
        const through = value => (forward ? `pass<Poll>(${value})` : value);
        const source = `
            type Poll = () => int32;
            function pass<T>(f: owned<T>): T { return move(f); }
            function stable(): int32 { return 7; }
            class Saved {
                readonly ask: origins<Poll, f>;
                constructor(f: owned<Poll>) { this.ask = move(f); }
            }
            class Mixed {
                readonly ask: origins<Poll, f>;
                constructor(f: owned<Poll>) { this.ask = move(f); }
            }
            function keep(f: owned<Poll | null>): int32 {
                if (f === null) return 0;
                const saved = new Saved(move(f));
                return saved.ask();
            }
            function observe(f: owned<Poll>): int32 { return f(); }
            function overwrite(f: owned<Poll>): int32 { f = stable; return f(); }
            function both(f: owned<Poll>): int32 {
                const mixed = new Mixed(move(f));
                return mixed.ask();
            }
            export function run(v: int32): int32 {
                const a = keep(${through("stable")}) + keep(null);
                const b = observe(${through("() => v")});
                return a + b + overwrite(() => v) + both(${through("stable")}) + both(${through("() => v")});
            }
            export function unknown(f: owned<Poll>): int32 { return keep(move(f)); }
        `;
        const assembly = checked(api, { library: true, source });
        const selected = api.textSelection(assembly, "run");
        for (const [name, expected] of [
            ["keep", true],
            ["observe", false],
            ["overwrite", false],
            ["both", false],
        ]) {
            assert.equal(api.independentFormal(selected, name, 0), expected, name + " forward=" + forward);
        }
        assert.equal(api.independentMember(assembly, selected, "Saved", 0), true);
        assert.equal(api.independentMember(assembly, selected, "Mixed", 0), false);
        const outside = api.textSelection(assembly, "unknown");
        assert.equal(api.independentFormal(outside, "keep", 0), false);
        assert.equal(api.independentMember(assembly, outside, "Saved", 0), false);
    }
}
