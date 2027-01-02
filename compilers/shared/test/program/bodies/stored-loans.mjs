import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { checked, selection } from "./readings.mjs";

function fieldOf(body, name) {
    const binding = body.bindings.find(item => item.name === name);
    assert.ok(binding, name);
    return binding.storage;
}

function example(api, source, entry = "run") {
    return selection(api, { library: true, source }, entry);
}

const edit = `
    class Edit {
        v: mut<int32, v>;
        constructor(v: mut<int32>) { this.v = v; }
        @drop end(this: mut<Edit>): void { this.v = 9; }
    }
`;

export function suspendedCallResults(api) {
    const source = `
        class Count {
            value: int32;
            constructor() { this.value = 0; }
        }
        function change(x: mut<Count>): mut<Count, x> { return x; }
        function watch(x: Count): borrow<Count, x> { return x; }
        async function pause(): Task<void> {}
        export async function run(): Task<int32> {
            let root = new Count();
            let value: mut<Count> = change(root);
            value.value = 1;
            await pause();
            value.value += 2;
            const view: borrow<Count> = watch(root);
            const before = view.value;
            await pause();
            return before + view.value;
        }
    `;
    for (const wait of [true, false]) {
        const chosen = example(api, wait ? source : source.replaceAll("await pause();", ""));
        const run = api.textBody(chosen, "run", null);
        for (const [name, lender] of [
            ["value", "change"],
            ["view", "watch"],
        ]) {
            const loan = fieldOf(run, name);
            assert.equal(loan.suspended, wait, name);
            assert.equal(loan.storedLoan, wait, name);
            const body = api.textBody(chosen, lender, null);
            assert.equal(body.signature.result.storedLoan, wait, lender);
            assert.equal(fieldOf(body, "x").storedLoan, wait, lender);
        }
        assert.equal(fieldOf(run, "root").storedLoan, false);
    }
}

export async function storedFields(api) {
    const input = await readFile("test/cases/corpus/closures/calls/arguments/closure-release-5.ts", "utf8");
    const selected = example(api, input, "f");
    const work = api.textBody(selected, "work", null);
    const log = fieldOf(work, "log");
    assert.equal(log.storedLoan, true);
    assert.equal(log.captured, false);
    assert.equal(log.escapes, false);
    assert.equal(log.addressRequired, false);
    assert.equal(log.replacesInput, false);
    assert.equal(fieldOf(work, "a").storedLoan, false);
    assert.equal(fieldOf(api.textBody(selected, "f", null), "log").storedLoan, false);

    for (const [file, entry, name] of [
        ["unions/copies/a-loan-for-change", "go", "v"],
        ["unions/copies/a-loan-for-change-inside-of-a-record", "go", "v"],
        ["unions/copies/a-loan-for-change-inside-of-a-class", "go", null],
        ["maps/loans/fresh-list-ends-the-loans", "run", "n"],
    ]) {
        const source = await readFile("test/cases/corpus/" + file + ".ts", "utf8");
        const program = example(api, source, entry);
        const local = fieldOf(api.textBody(program, entry, null), "x");
        assert.equal(local.addressRequired, true, file);
        assert.equal(local.storedLoan, false, file);
        if (name !== null) {
            const formal = fieldOf(api.textMethod(program, "constructor", null), name);
            assert.equal(formal.storedLoan, true, file);
            assert.equal(formal.addressRequired, true, file);
            assert.equal(formal.replacesInput, false, file);
        }
    }
    const writes = example(
        api,
        edit +
            `
        function work(x: mut<int32>): void { const e = new Edit(x); }
        export function run(): int32 { let x: int32 = 1; work(x); return x; }
    `,
    );
    const x = fieldOf(api.textBody(writes, "run", null), "x");
    assert.equal(x.addressRequired, true);
    assert.equal(x.storedLoan, false);
    const formal = fieldOf(api.textBody(writes, "work", null), "x");
    assert.equal(formal.storedLoan, true);
    assert.equal(formal.replacesInput, true);
}

export function storedOrigins(api) {
    const indirect = example(
        api,
        edit +
            `
        function keep(n: mut<int32>): void { const e = new Edit(n); }
        function work(f: (x: mut<int32>) => void, x: mut<int32>): void { f(x); }
        export function run(x: mut<int32>): void { work(keep, x); }
    `,
    );
    for (const [name, variable] of [
        ["run", "x"],
        ["work", "x"],
        ["keep", "n"],
    ]) {
        assert.equal(fieldOf(api.textBody(indirect, name, null), variable).storedLoan, true, name);
    }
    const through = example(
        api,
        edit +
            `
        function lend(n: mut<int32>): mut<int32, n> { return n; }
        export function run(x: mut<int32>): void { const m = new Edit(lend(x)); }
    `,
    );
    assert.equal(fieldOf(api.textBody(through, "run", null), "x").storedLoan, true);

    const projected = example(
        api,
        edit +
            `
        class Box { n: int32; constructor() { this.n = 0; } }
        function work(box: mut<Box>): void { const e = new Edit(box.n); }
        export function run(): void { let box = new Box(); work(box); }
    `,
    );
    const box = fieldOf(api.textBody(projected, "work", null), "box");
    assert.equal(fieldOf(api.textBody(projected, "run", null), "box").addressRequired, false);
    assert.equal(box.storedLoan, true);
    assert.equal(box.addressRequired, false);
    assert.equal(box.replacesInput, false);

    const captured = example(
        api,
        `
        class C {
            n: int32;
            constructor() { this.n = 5; }
            see(): int32 { const f = (): int32 => this.n; return f(); }
        }
        export function run(): int32 { return new C().see(); }
    `,
    );
    const method = api.textMethod(captured, "see", null);
    assert.equal(api.textBinding(method, method.signature.receiver.position).storage.storedLoan, true);

    const control = example(
        api,
        `
        class Box { n: int32; constructor(n: int32) { this.n = n; } }
        function change(x: mut<int32>): void { x = 4; }
        export function run(x: mut<int32>, y: int32): int32 { change(x); return new Box(y).n; }
    `,
    );
    const body = api.textBody(control, "run", null);
    assert.equal(fieldOf(body, "x").replacesInput, true);
    assert.ok(body.bindings.every(binding => binding.storage.storedLoan === false));
}

export function storedExternal(api) {
    const attribute = `
        import { attr, native } from "lang:attributes";
        attr(native({ fails: false, reenters: false, executor: "caller", thread: "program", requires: "nothing" }), {
            x: native({ escapes: "result", writes: ["none", "none"] }),
            y: native({ escapes: "no", writes: ["none", "none"] }),
        });
    `;
    for (const [result, use, stored] of [
        ["mut<int32, x>", "new Holder(lend(x, y))", true],
        ["origins<Holder, x>", "lend(x, y)", true],
        ["mut<int32, x>", "lend(x, y)", false],
    ]) {
        const selected = example(
            api,
            `
            ${attribute}
            declare function lend(x: mut<int32>, y: mut<int32>): ${result};
            class Holder { n: mut<int32, n>; constructor(n: mut<int32>) { this.n = n; } }
            function work(x: mut<int32>, y: mut<int32>): void { const h = ${use}; }
            export function run(): void { let a = 1; let b = 2; work(a, b); }
        `,
        );
        const body = api.textBody(selected, "work", null);
        const caller = api.textBody(selected, "run", null);
        for (const [name, local] of [
            ["x", "a"],
            ["y", "b"],
        ]) {
            const input = fieldOf(body, name);
            assert.equal(input.storedLoan, stored && name === "x", result + " " + use + " " + name);
            assert.equal(input.addressRequired, true, result + " " + use + " " + name);
            assert.equal(fieldOf(caller, local).addressRequired, true, local);
            assert.equal(input.replacesInput, false);
        }
    }
}

function releaseBacking(api) {
    // The array itself can be live at a wait without any projection
    // surviving it. Only the last case keeps an element loan in the frame.
    for (const [hook, wait, view] of [
        ["this.data.n = 0;", false, false],
        ["observe(this.data);", false, false],
        ["observe(this.data);", true, false],
        ["observe(this.data);", true, true],
    ]) {
        const source = `
            ${wait ? 'import { later } from "./turn";' : ""}
            class Data {
                n: int32;
                constructor(n: int32) { this.n = n; }
            }
            function observe(data: Data): int32 { return data.n; }
            class Ticket {
                data: Data;
                constructor(n: int32) { this.data = new Data(n); }
                @drop end(this: mut<Ticket>): void { ${hook} }
            }
            export ${wait ? "async " : ""}function run(): ${wait ? "Task<int32>" : "int32"} {
                let row: Ticket[2] = [new Ticket(1), new Ticket(2)];
                row[1] = new Ticket(3);
                ${view ? "const data: borrow<Data> = row[1].data;" : ""}
                ${wait ? "await later();" : ""}
                return ${view ? "data" : "row[1].data"}.n;
            }
        `;
        const chosen = selection(api, { library: true, turn: wait, source }, "run");
        const row = fieldOf(api.textBody(chosen, "run", null), "row");
        assert.equal(row.suspended, wait, source);
        assert.equal(row.requiresBacking, view, source);
    }
}

export async function sliceBacking(api) {
    releaseBacking(api);
    for (const file of ["a-half-is-returned", "a-half-is-returned-for-change"]) {
        const source = await readFile("test/cases/corpus/slices/split/loops/" + file + ".ts", "utf8");
        const selected = example(api, source);
        const rest = api.textBody(selected, "rest", null);
        const input = fieldOf(rest, "xs");
        assert.equal(input.requiresBacking, true, file);
        assert.equal(input.storedLoan, false, file);
        assert.equal(input.addressRequired, false, file);
        assert.equal(fieldOf(rest, "high").requiresBacking, true, file);
        assert.equal(fieldOf(api.textBody(selected, "run", null), "xs").requiresBacking, true, file);
    }

    const local = example(
        api,
        `
        export function run(xs: Slice<int32>): int32 {
            const [, high] = xs.split(1);
            return high[0];
        }
    `,
    );
    const read = api.textBody(local, "run", null);
    assert.equal(fieldOf(read, "xs").requiresBacking, false);
    assert.equal(fieldOf(read, "high").requiresBacking, false);
}

export async function storedProjection(api) {
    const source = await readFile(
        "test/cases/corpus/loans/origins/loan-lifetimes/closure-with-part-of-returned-loan.ts",
        "utf8",
    );
    const body = api.textBody(example(api, source, "f"), "f", null);
    const projected = fieldOf(body, "p");
    assert.equal(projected.captured, true);
    const support = projected.support.find(item => item.reborrow && item.backing.path.length > 0);
    assert.ok(support);
    const saved = api.textBinding(body, support.backing.root.value.position);
    assert.equal(saved.name, null);
    assert.equal(saved.storage.storedLoan, true);
    assert.equal(projected.storedLoan, true);
    assert.equal(saved.storage.captured, false);
    assert.equal(saved.storage.addressRequired, false);
    assert.equal(saved.storage.escapes, false);
    assert.equal(fieldOf(body, "r").storedLoan, false);

    const read = example(api, source.replace("use(() => p.n)", "p.n"), "f");
    assert.ok(api.textBody(read, "f", null).bindings.every(binding => !binding.storage.storedLoan));
}

export function constantLoans(api) {
    const source = `
        import { attr, native } from "lang:attributes";
        attr(native({ fails: false, reenters: false, executor: "caller", thread: "program", requires: "nothing" }), {
            value: native({ escapes: "result" }),
        });
        declare function send(value: string): borrow<string, value>;
        const greeting = "hello";
        const other = "hello";
        function read(value: string): void {}
        function forward(value: string): borrow<string, value> { return value; }
        class View {
            value: borrow<string, value>;
            constructor(value: string) { this.value = value; }
        }
        export function local(): void { read(greeting); }
        export function result(): void { const loan: borrow<string> = forward(greeting); }
        export function field(): void { const view = new View(greeting); }
        export function outside(): void { send(greeting); }
        export function both(): void {
            const localLoan: borrow<string> = other;
            read(localLoan);
            send(greeting);
        }
    `;
    const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
    const answer = api.checkSource(build(api, project));
    assert.deepEqual(answer.diagnostics, []);
    assert.ok(answer.assembly);
    function selected(entry) {
        const chosen = api.textSelection(answer.assembly, entry);
        const body = api.textBody(chosen, entry, null);
        const constants = body.rows.expressions
            .filter(row => api.variantExpression(row.kind) === "Read")
            .map(row => row.kind.value.root)
            .filter(root => api.variantRoot(root) === "ModuleConstant")
            .map(root => root.value);
        return { chosen, constants };
    }
    const { chosen, constants } = selected("both");
    assert.equal(constants.length, 2);
    const [other, greeting] = constants;
    assert.notDeepEqual(other, greeting);
    assert.equal(api.constantLoanEscapes(chosen, greeting), true);
    assert.equal(api.constantLoanEscapes(chosen, other), false);
    for (const entry of ["result", "field", "outside", "local"]) {
        const run = selected(entry);
        assert.deepEqual(run.constants, [greeting], entry);
        assert.equal(api.constantLoanEscapes(run.chosen, greeting), entry !== "local", entry);
        assert.equal(api.constantLoanEscapes(run.chosen, other), false, entry);
    }
    assert.equal(api.constantLoanEscapes(chosen, greeting), true);
}

export function suspendedLoans(api) {
    const source = `
        import { later } from "./turn";
        const fallback = "text";
        function read(a: string): void {}
        export async function wait(): Task<string> {
            const a: borrow<string> = fallback;
            await later();
            return a + ":" + fallback;
        }
        export async function local(): Task<string> {
            const a: borrow<string> = fallback;
            read(a);
            await later();
            return "ok";
        }
        export async function capture(): Task<string> {
            const a: borrow<string> = fallback;
            const f = async (): Task<string> => a + "!";
            return await f();
        }
        export function* yieldLoan(): Sequence<string> {
            const a: borrow<string> = fallback;
            yield "one";
            yield a + ":";
        }
    `;
    const assembly = checked(api, { library: true, turn: true, source });
    for (const entry of ["wait", "local", "capture", "yieldLoan"]) {
        const chosen = api.textSelection(assembly, entry);
        const body = api.textBody(chosen, entry, null);
        const initial = body.rows.statements.find(row => row.kind.value.initial)?.kind.value.initial;
        assert.equal(initial.literalLoanEscapes, false, entry);
        const { root } = api.textExpression(body, initial.expression).kind.value;
        assert.equal(api.variantRoot(root), "ModuleConstant");
        assert.equal(fieldOf(body, "a").suspended, entry === "wait" || entry === "yieldLoan", entry);
        assert.equal(api.constantLoanEscapes(chosen, root.value), entry !== "local", entry);
    }
}

export function lentLiterals(api) {
    const source = `
        import { later } from "./turn";
        function read(a: string | null): void {}
        export async function run(): Task<void> {
            const a: borrow<string | null> = null;
            read(a);
            const b: borrow<string | null> = null;
            await later();
            read(b);
        }
    `;
    const selected = selection(api, { library: true, turn: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    const initials = body.rows.statements.map(row => row.kind.value.initial).filter(Boolean);
    assert.equal(initials.length, 2);
    for (const use of initials) {
        assert.equal(api.variantAccess(use.access), "Lend");
        assert.equal(api.variantExpression(api.textExpression(body, use.expression).kind), "Literal");
    }
    assert.deepEqual(
        initials.map(use => use.literalLoanEscapes),
        [false, true],
    );
}

function instances(api, source, entry, name) {
    const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
    const { assembly, diagnostics } = api.checkSource(build(api, project));
    assert.deepEqual(diagnostics, []);
    const selected = api.textSelection(assembly, entry);
    const result = [];
    for (const { number, device, proof } of api.readings(assembly, selected)) {
        const body = api.readingBody(selected, number, device);
        if (body.definition.name === name) {
            result.push({ body, expressions: proof.expressions.map(id => api.textExpression(body, id)) });
        }
    }
    assert.ok(result.length, name);
    return result;
}

export async function interfaceLoans(api) {
    const source = await readFile("test/cases/corpus/generics/instances/claims/type-parameter.ts", "utf8");
    const selected = example(api, source);
    const input = fieldOf(api.textBody(selected, "outer", null), "source");
    assert.equal(input.interfaceLoan, true);
    assert.equal(input.addressRequired, false);
    assert.equal(input.storedLoan, false);
    assert.equal(input.captured, false);
    assert.equal(input.escapes, false);
    assert.equal(fieldOf(api.textBody(selected, "first", null), "source").interfaceLoan, false);

    const forwarded =
        source +
        `
        export function relay(x: A, y: A): string { return outer(x); }
    `;
    const relay = api.textBody(example(api, forwarded, "relay"), "relay", null);
    assert.equal(fieldOf(relay, "x").interfaceLoan, true);
    assert.equal(fieldOf(relay, "y").interfaceLoan, false);

    const generic = await readFile(
        "test/cases/corpus/interfaces/through-values/generic-class-through-interface.ts",
        "utf8",
    );
    const seen = [];
    for (const { body, expressions } of instances(api, generic, "bound", "through")) {
        const cast = expressions.find(row => api.variantExpression(row.kind) === "Cast");
        const delivered = cast.kind.value.delivery !== null;
        assert.equal(fieldOf(body, "v").interfaceLoan, delivered);
        seen.push(delivered);
    }
    assert.deepEqual(seen.sort(), [false, true]);
}

export async function savedBase(api) {
    const source = await readFile(
        "test/cases/corpus/loans/origins/loan-lifetimes/view-of-part-of-returned-loan.ts",
        "utf8",
    );
    savedLoan(api, source, "f");
    const declarations = source.slice(0, source.indexOf("export function f"));
    for (const [index, field] of ["left", "right"].entries()) {
        for (const local of [true, false]) {
            for (const call of [`id(r.${field})`, `r.${field}.at()`]) {
                const program =
                    declarations +
                    `
                    type W = { left: F, right: F };
                    export function run(${local ? "" : "r: W"}): int32 {
                        ${local ? "const r: W = { left: new F(1), right: new F(2) };" : ""}
                        const v = new V(${call}.parsed);
                        return v.p.n;
                    }
                `;
                const place = savedLoan(api, program, "run");
                assert.equal(place.path.at(-1).value.index, index, call);
            }
        }
    }
}

function savedLoan(api, source, entry) {
    const [{ body, expressions }] = instances(api, source, entry, entry);
    const projection = expressions.find(
        row => api.variantExpression(row.kind) === "Projection" && row.kind.value.base.save !== null,
    );
    const base = projection.kind.value.base;
    const loan = api.textBinding(body, base.save.position);
    assert.equal(loan.storage.storedLoan, true);
    assert.equal(base.wholeBacking, null);
    assert.equal(base.last, false);
    const whole = loan.storage.support.filter(right => right.part.length === 0);
    assert.ok(whole.length > 0);
    assert.deepEqual(base.support, whole);
    for (const right of base.support) {
        const origin = api.textBinding(body, right.backing.root.value.position);
        assert.equal(origin.name, "r");
        assert.equal(right.last, false);
        assert.deepEqual(right.backing.path, []);
        assert.equal(right.reborrow, false);
    }
    const call = api.textExpression(body, base.expression).kind.value;
    return api.textExpression(body, (call.receiver ?? call.inputs[0]).expression).place;
}

export function localLoans(api) {
    for (const mode of ["mut", "borrow"]) {
        const source = `
            export function sum(x: int32, y: int32, flag: boolean): int32 {
                let left = x;
                let right = y;
                const unused: ${mode}<int32> = flag ? left : right;
                return left + right;
            }
        `;
        const body = api.textBody(example(api, source, "sum"), "sum", null);
        const target = fieldOf(body, "unused");
        const roots = target.support.map(right => {
            assert.deepEqual(right.part, []);
            assert.deepEqual(right.backing.path, []);
            assert.equal(right.last, false);
            assert.equal(right.reborrow, true);
            return api.textBinding(body, right.backing.root.value.position).name;
        });
        assert.deepEqual(roots.sort(), ["left", "right"]);
        for (const name of ["left", "right", "unused"]) {
            const storage = fieldOf(body, name);
            assert.equal(storage.addressRequired, mode === "mut", name);
            assert.equal(storage.replacesInput, false);
            assert.equal(storage.storedLoan, false);
            assert.equal(storage.sharedCell, false);
        }
        for (const name of ["x", "y", "flag"]) {
            assert.equal(fieldOf(body, name).addressRequired, false, name);
        }
    }

    const source = `
        class Pair {
            n: int32;
            constructor(value: int32) { this.n = value; }
        }
        export function run(): int32 {
            let pair = new Pair(1);
            const unused: mut<int32> = pair.n;
            return pair.n;
        }
    `;
    const body = api.textBody(example(api, source), "run", null);
    assert.equal(fieldOf(body, "pair").addressRequired, false);
    const loan = fieldOf(body, "unused");
    assert.equal(loan.addressRequired, true);
    assert.equal(loan.support.length, 1);
    const [right] = loan.support;
    assert.equal(api.textBinding(body, right.backing.root.value.position).name, "pair");
    assert.equal(right.backing.path.at(-1).value.index, 0);
}

export async function resultLoans(api) {
    const source = await readFile(
        "test/cases/corpus/loans/origins/loan-lifetimes/view-of-part-of-returned-loan.ts",
        "utf8",
    );
    const paths =
        source +
        `
        type W = { left: F, right: F };
        export function retained(r: W): int32 {
            const n = id(r.left).parsed.n;
            const v = new V(id(r.right).parsed);
            return n + v.p.n;
        }
        export function immediate(r: W): int32 { return id(r.right).parsed.n; }
    `;
    const check = (body, stored, delivered) => {
        assert.equal(body.signature.result.storedLoan, stored, body.definition.name);
        assert.equal(body.signature.result.interfaceLoan, delivered, body.definition.name);
    };
    const retained = example(api, paths, "retained");
    check(api.textBody(retained, "id", null), true, false);
    check(api.textBody(retained, "retained", null), false, false);
    check(api.textBody(example(api, paths, "immediate"), "id", null), false, false);
    check(api.textMethod(example(api, paths, "f"), "at", null), true, false);

    const generic = await readFile("test/cases/corpus/generics/instances/claims/type-parameter.ts", "utf8");
    const forwarded =
        generic +
        `
        function give(x: A): borrow<A, x> { return x; }
        function relay(x: A): borrow<A, x> { return give(x); }
        export function send(x: A): string { return first(relay(x)); }
    `;
    const sent = example(api, forwarded, "send");
    check(api.textBody(sent, "give", null), false, true);
    check(api.textBody(sent, "relay", null), false, true);
    check(api.textBody(sent, "send", null), false, false);
}

export function indirectBacking(api) {
    // At an open T the callback receives a loan from the array. With the
    // concrete string the input is an independent copy before the call.
    for (const generic of [true, false]) {
        for (const dispatch of [false, true]) {
            const signature = type => (dispatch ? `See<${type}>` : `(item: ${type}) => uint32`);
            const call = dispatch ? "see.read(row)" : "see(row)";
            const local = dispatch ? "new Count()" : '(item) => item === "ab" ? 2 : 3';
            const item = generic ? "T" : "string";
            for (const outside of [false, true]) {
                const source = `
                    interface See<E> { read(item: E): uint32; }
                    class Count implements See<string> {
                        read(item: string): uint32 { return item === "ab" ? 2 : 3; }
                    }
                    function each<${generic ? "T, " : ""}N extends comptime<uint32>>(
                        rows: ${item}[N], see: ${signature(item)}
                    ): uint32 {
                        let all: uint32 = 0;
                        for (const row of rows) { all += ${call}; }
                        return all;
                    }
                    export function run(${outside ? "visit: " + signature("string") : ""}): uint32 {
                        const words: string[2] = ["ab", "cde"];
                        return each<${generic ? "string, " : ""}2>(words, ${outside ? "visit" : local});
                    }`;
                const chosen = example(api, source);
                const expected = outside && generic;
                assert.equal(fieldOf(api.textBody(chosen, "each", null), "rows").requiresBacking, expected, source);
                assert.equal(fieldOf(api.textBody(chosen, "run", null), "words").requiresBacking, expected, source);
            }
        }
    }
}

export async function indirectResults(api) {
    const source = await readFile(
        "test/cases/corpus/loans/origins/loan-lifetimes/view-of-part-of-returned-loan.ts",
        "utf8",
    );
    const choices =
        source +
        `
        function other(v: F): borrow<F, v> { return v; }
        type Read = (v: F) => borrow<F, v>;
        function store(fn: Read, x: F): int32 { const kept = new V(fn(x).parsed); return kept.p.n; }
        function look(fn: Read, x: F): int32 { return fn(x).parsed.n; }
        export function apply(x: F): int32 { return store(id, x) + look(other, x); }
        export function once(x: F): int32 { return look(id, x); }

        interface Pick { get(v: F): borrow<F, v>; }
        class First implements Pick { constructor() {} get(v: F): borrow<F, v> { return v; } }
        class Last implements Pick { constructor() {} get(v: F): borrow<F, v> { return v; } }
        function stored(fn: Pick, x: F): int32 { const kept = new V(fn.get(x).parsed); return kept.p.n; }
        function looked(fn: Pick, x: F): int32 { return fn.get(x).parsed.n; }
        export function dispatch(x: F): int32 { return stored(new First(), x) + looked(new Last(), x); }
        export function inspect(x: F): int32 { return looked(new First(), x); }
    `;
    for (const [entry, kind, methods, retained] of [
        ["apply", "Callable", ["id", "other"], true],
        ["once", "Callable", ["id"], false],
        ["dispatch", "DispatchSlot", ["get", "get"], true],
        ["inspect", "DispatchSlot", ["get"], false],
    ]) {
        const project = projectOf({ library: true, source: choices, ambient: { app: ["lang:all"] } });
        const { assembly, diagnostics } = api.checkSource(build(api, project));
        assert.deepEqual(diagnostics, []);
        const selected = api.textSelection(assembly, entry);
        const seen = [];
        const results = [];
        for (const { number, device, proof } of api.readings(assembly, selected)) {
            const body = api.readingBody(selected, number, device);
            if (methods.includes(body.definition.name)) {
                seen.push(body.definition.name);
                results.push(body.signature.result);
            }
            for (const id of proof.expressions) {
                const row = api.textExpression(body, id);
                if (api.variantExpression(row.kind) !== "Call") {
                    continue;
                }
                const target = row.kind.value.target.target;
                if (api.variantTarget(target) !== kind) {
                    continue;
                }
                if (kind === "Callable") {
                    assert.equal(target.value.known, null);
                } else {
                    assert.equal(target.value.suppliers.length, methods.length);
                }
                results.push(target.value.result);
            }
        }
        assert.deepEqual(seen.sort(), methods, entry);
        assert.equal(results.length, methods.length * 2, entry);
        for (const result of results) {
            assert.equal(result.storedLoan, retained, entry);
            assert.equal(result.interfaceLoan, false, entry);
        }
    }
}
