import assert from "node:assert/strict";
import { test } from "node:test";
import { addExecutor, addFrame } from "../entry/executor.mjs";

export function compoundStores(compile, client) {
    test("a compound operator reads the previous value of its selected place before the right operand", () => {
        const api = client();
        const body = compile(`
        class C {
            n: int32;
            constructor(n: int32) { this.n = n; }
            static [operators.add](a: int32, b: C): int32 { return a + b.n; }
        }
        export function run(): int32 { let c = 1; const d = new C(2); c += d; return c + d; }
    `)();
        const store = body.named("store")[0].value;
        assert.equal(store.condition, null);
        const { old, saved } = store.previous;
        assert.equal(api.phaseName(body.event(old).phase), "Observe");
        assert.ok(store.place.handoff.phase < old.phase && old.phase < store.replace.phase);
        const call = body.expression(store.value);
        const first = body.expression(call.value.inputs[0]);
        assert.equal(first.name, "read");
        assert.deepEqual(first.value.root.value, saved);
        assert.equal(api.bindingAt(body.sample, saved).mode.access.label, "Read");
        assert.notDeepEqual(saved, body.place(store.place).root.value);
    });

    test("a text extension keeps its old read distinct from an ordinary store", () => {
        const api = client();
        const body = compile(`export function run(s: string): string {
        let text = ""; text = s; text += s; return text;
    }`)();
        const [plain, extension] = body.named("store").map(row => row.value);
        assert.equal(plain.previous, null);
        const { old, saved } = extension.previous;
        assert.equal(api.phaseName(body.event(old).phase), "Observe");
        const first = body.expression(body.expression(extension.value).value.parts[0]);
        assert.deepEqual(first.value.root.value, saved);
    });

    test("a compound expression reads the retained previous operand once and produces a fresh value", () => {
        const api = client();
        const select = compile(`
        class All { list: string; constructor(s: string) { this.list = s; } }
        function g(): string { return "g"; }
        export function run(s: string): string { let result = s; result += g(); return result; }
        export function field(all: mut<All>, n: int32): void { all.list += \`\${n}\`; }
    `);
        for (const name of ["run", "field"]) {
            const body = select(name);
            const store = body.named("store")[0].value;
            const joined = body.expression(store.value);
            const first = joined.value.parts[0];
            assert.ok(body.place(store.place));
            assert.deepEqual(body.expression(first).value.root.value, store.previous.saved);
            assert.equal(first.save, null);
            assert.equal(joined.row.place, null);
            assert.equal(body.place(store.value), null);
            assert.equal(api.variantAccess(store.value.access), "MoveValue");
        }
    });

    test("an update installs its own computed result and keeps no anonymous source", () => {
        const api = client();
        const body = compile(`export function run(x: mut<int32>, n: int32): void { x += n; }`)();
        const update = body.named("update")[0].value;
        const entries = api.cleanupOf(body.sample, true).entries;
        const writes = entries.map(row => row.install).filter(Boolean);
        assert.equal(writes.length, 1);
        assert.deepEqual(writes[0].at, update.install);
        assert.deepEqual(writes[0].destination, body.place(update.place));
        assert.equal(writes[0].source, null);
    });

    test("a conditional store keeps its selection when the replacement cannot return", () => {
        const api = client();
        const select = compile(`
        function stop(): never { throw new Error("stop"); }
        export function run(x: int32 | null): int32 { let r = x; r ??= stop(); return r; }
        export function flag(x: boolean): boolean { let r = x; r &&= stop(); return r; }
    `);
        for (const name of ["run", "flag"]) {
            const body = select(name);
            const store = body.named("store")[0].value;
            assert.ok(store.condition);
            assert.equal(api.bindingAt(body.sample, body.place(store.place).root.value).name, "r");
        }
    });
}

export function installedResults(compile, client) {
    test("a coalesced owner survives failure of a later argument in its own home", () => {
        const api = client();
        const body = compile(`
            class Mark {
                n: int32;
                constructor(n: int32) { this.n = n; }
                @drop end(this: mut<Mark>): void { this.n = 0; }
            }
            function maybe(on: boolean): Mark | null { return on ? new Mark(3) : null; }
            function next(on: boolean): int32 { if (on) throw new Error("next"); return 2; }
            function take(x: owned<Mark>, n: int32): int32 { return x.n + n; }
            export function run(on: boolean): int32 {
                return take(maybe(on) ?? maybe(!on) ?? new Mark(6), next(on));
            }
        `)();
        const call = body.named("call").find(row => row.value.inputs.length === 2);
        const [joined, later] = call.value.inputs;
        const outer = body.expression(joined).value;
        assert.ok(outer.acquire);
        assert.ok(body.expression(outer.left).value.acquire);
        assert.ok(joined.save);
        assert.notDeepEqual(joined.save, outer.left.save);
        assert.equal(body.expression(later).name, "call");
        for (const keep of [true, false]) {
            const cleanup = api.cleanupOf(body.sample, keep);
            const ends = [
                ...cleanup.regions.flatMap(region => region?.form.value.ends ?? []),
                ...cleanup.generals
                    .flatMap(plan => plan.steps)
                    .filter(step => api.variantStep(step) === "Action")
                    .map(step => step.value),
            ].filter(end => api.variantWork(end.work) === "EndValue");
            assert.ok(ends.some(end => end.work.value.value.root.value.position === joined.save.position));
        }
    });

    test("an owned spread supplies the discarded part as well as the installed part", () => {
        const api = client();
        const body = compile(`
        class A { n: int32; constructor(n: int32) { this.n = n; } }
        export function run(): int32 {
            const p = { a: new A(1), b: new A(2) };
            const q = { ...move(p), b: new A(3) };
            return q.a.n * 10 + q.b.n;
        }
    `)();
        const groups = body.expressions
            .filter(row => api.variantExpression(row.row.kind) === "Construct")
            .flatMap(row => row.value.parts)
            .filter(part => api.variantConstruction(part) === "FieldGroup");
        assert.equal(groups.length, 1);
        const { fields, parts } = groups[0].value;
        assert.equal(fields.length, 1);
        assert.equal(parts.length, 2);
        assert.notDeepEqual(parts[0], parts[1]);
        const cleanup = api.cleanupOf(body.sample, true);
        const steps = cleanup.regions.flatMap(region => region?.form.value.ends ?? []);
        assert.ok(
            steps.some(
                end =>
                    end.work.value.binding?.position === parts[1].position ||
                    end.work.value.value?.root?.value.position === parts[1].position,
            ),
        );
    });

    test("a borrowed interface delivery retains its constructed referent", () => {
        const api = client();
        const body = compile(`
        interface Shape { area(): int32; }
        class Rectangle implements Shape {
            side: int32;
            constructor(side: int32) { this.side = side; }
            area(): int32 { return this.side * this.side; }
        }
        function size(s: Shape): int32 { return s.area(); }
        export function run(): int32 { return size(new Rectangle(3)); }`)();
        const cast = body.expressions.find(row => api.variantExpression(row.row.kind) === "Cast");
        assert.ok(cast.value.delivery);
        const operand = cast.value.value;
        assert.equal(body.expression(operand).name, "call");
        assert.equal(api.variantAccess(operand.access), "Lend");
        assert.deepEqual(operand.save, body.place(operand).root.value);
    });

    test("a discarded owning result is saved for its end and an installed result for its replacement", () => {
        const api = client();
        const select = compile(`
        class Token {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Token>): void { this.n = 0; }
        }
        function make(): Token { return new Token(1); }
        export function run(): void { let list: Token[] = [make()]; list.pop(); }
        export function discard(): void { make(); }
        export function replace(value: mut<Token>): void { value = make(); }
    `);
        for (const name of ["run", "discard"]) {
            const body = select(name);
            const operand = body.statements.find(row => api.variantStatement(row.row.kind) === "Evaluate").value.value;
            assert.equal(body.expression(operand).name, "call");
            assert.ok(operand.save);
            const cleanup = api.cleanupOf(body.sample, true);
            const ends = cleanup.regions.flatMap(region => region?.form.value.ends ?? []);
            assert.ok(ends.some(end => end.work.value.value?.root?.value.position === operand.save.position));
            if (name === "run") {
                const declaration = body.named("declare")[0].value;
                const initial = declaration.initial;
                assert.equal(initial.save, null);
                const receiver = body.expression(initial).value.receiver;
                assert.equal(api.bindingAt(body.sample, receiver).name, null);
                assert.notDeepEqual(receiver, declaration.binding);
                assert.ok(body.event(declaration.complete).reachable);
                // A declaration supplies its own initial value. Only a replacement needs Install.
                assert.equal(
                    cleanup.entries.some(entry => entry.install),
                    false,
                );
            }
        }
        const body = select("replace");
        const store = body.named("store")[0].value;
        const install = api.cleanupOf(body.sample, true).entries.find(entry => entry.install).install;
        assert.equal(body.expression(store.value).name, "call");
        assert.deepEqual(store.value.save, install.source.value);
        assert.deepEqual(body.place(store.place), install.destination);
    });
}

export function stagedBindings(compile, client) {
    test("a computed address supplies the same saved root to the store and the displaced owner’s end", () => {
        const api = client();
        for (const nested of [false, true]) {
            const body = compile(`
            import { Block, edit } from "lang:storage";
            import { unsafe } from "lang:unsafe";
            class Item {
                n: int32;
                constructor(n: int32) { this.n = n; }
                @drop end(this: mut<Item>): void { this.n = 0; }
            }
            type Row = { key: int32; value: Item };
            type Outer = { row: Row };
            export function run(data: mut<Block<${nested ? "Outer" : "Row"}>>, at: uint32, value: owned<Item>): void {
                unsafe(() => edit(data, at))${nested ? ".row" : ""}.value = move(value);
            }`)();
            const store = body.named("store")[0].value;
            const place = body.place(store.place);
            let base = body.expression(store.place).value.base;
            if (nested) {
                base = body.expression(base).value.base;
            }
            assert.equal(body.expression(base).name, "call");
            assert.equal(body.named("call").length, 1);
            assert.equal(api.variantAccess(base.access), "SelectOnly");
            assert.deepEqual(base.save, place.root.value);
            assert.equal(base.observe.node.value.position, body.expression(base).position);
            const end = api
                .cleanupOf(body.sample, true)
                .generals.flatMap(plan => plan.steps)
                .filter(step => api.variantStep(step) === "Action" && api.variantWork(step.value.work) === "EndValue")
                .map(step => step.value.work.value.value)
                .find(location => location.root.value.position === base.save.position);
            assert.deepEqual(end, place);
        }
    });

    test("required list elements enter staging before either authored binding is acquired", () => {
        const api = client();
        const body = compile(`
        class Item {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Item>): void { this.n = 0; }
        }
        export function run(xs: owned<Item[]>): int32 {
            const [a, , c] = move(xs);
            return a.n * 10 + c.n;
        }`)();
        const [pattern] = body.named("destructure");
        const checks = body.named("bound").map(row => row.value);
        assert.equal(pattern.value.parts.length, 3);
        assert.equal(pattern.value.parts[1].binding, null);
        assert.deepEqual(
            checks.map(check => check.index),
            [0, 2],
        );
        const stages = new Set();
        for (const check of checks) {
            const part = pattern.value.parts[check.index];
            const { staged, binding, acquire } = check.delivery;
            stages.add(staged.position);
            assert.deepEqual(part.binding, staged);
            assert.notDeepEqual(binding, staged);
            assert.equal(api.bindingAt(body.sample, staged).name, null);
            const target = api.bindingAt(body.sample, binding);
            assert.equal(target.name, check.index === 0 ? "a" : "c");
            assert.equal(target.declaration.position, pattern.position);
            assert.equal(api.phaseName(body.event(acquire).phase), "Acquire");
            assert.ok(check.check.phase < acquire.phase);
        }
        assert.equal(stages.size, 2);
    });

    test("a new function that the callee changes has a home, and a new value that it only reads has none", () => {
        const api = client();
        const closure = compile(`
        function change(k: mut<() => void>): void { k(); }
        export function run(): int32 {
            let n = 1;
            change((): void => { n = 2; });
            return n;
        }`)();
        const input = closure.named("call")[0].value.inputs[0];
        assert.equal(api.variantExpression(closure.expression(input).row.kind), "FunctionValue");
        assert.equal(api.variantAccess(input.access), "Lend");
        assert.deepEqual(input.save, closure.place(input).root.value);
        assert.deepEqual(input.save, input.wholeBacking.root.value);
        const capture = closure.expression(input).value.captures[0];
        assert.equal(capture.save, null);
        assert.equal(api.bindingAt(closure.sample, closure.place(capture).root.value).name, "n");

        const values = compile(`
        class Point { x: int32; constructor() { this.x = 1; } }
        function touch(p: Point): void { const n = p.x; }
        function make(): Point { return new Point(); }
        export function run(): void { let p = new Point(); touch(p); touch(new Point()); touch(make()); }`)();
        const inputs = values.named("call").flatMap(row => row.value.inputs);
        assert.equal(inputs.length, 3);
        assert.equal(inputs[0].save, null);
        for (const use of inputs.slice(1)) {
            assert.equal(api.variantAccess(use.access), "Lend");
            // The call reads the new value at once, so it needs no home of its own.
            assert.equal(use.save, null);
            assert.deepEqual(use.wholeBacking.root.value, values.place(use).root.value);
        }
    });
}

// The index waits in a home of its own, or it is the variable that `kept` names.
function checkMeasurement(api, body, event, base, selector, kept = null) {
    assert.equal(api.variantCheck(event.check), "BoundCheck");
    const bound = event.check.value;
    assert.equal(api.variantLimit(bound.length), "MeasuredLength");
    const measured = bound.length.value;
    assert.deepEqual(measured.base, base.expression);
    assert.deepEqual(measured.at.node, event.point.node);
    assert.ok(measured.at.phase < event.point.phase);
    assert.equal(api.phaseName(body.event(measured.at).phase), "Invoke");
    assert.deepEqual(measured.binding.owner, base.expression.owner);
    assert.equal(api.bindingAt(body.sample, measured.binding).names.stem, "count");
    assert.equal(api.variantLimit(bound.index), "Location");
    assert.deepEqual(bound.index.value.path, []);
    const index = bound.index.value.root.value;
    if (kept === null) {
        assert.deepEqual(index, selector.save);
    } else {
        assert.equal(selector.save, null);
        assert.equal(api.bindingAt(body.sample, index).name, kept);
    }
    assert.notDeepEqual(measured.binding, index);
    assert.deepEqual(selector.observe.node.value, selector.expression);
}

export function measuredBounds(compile, client) {
    test("an effectful selector supplies one saved index before the measured bound", () => {
        const api = client();
        const body = compile(`
function position(i: mut<uint32>): uint32 { i += 1; return i; }
export function run(xs: int32[], i: mut<uint32>): int32 { return xs[position(i)]; }`)();
        const projection = body.named("projection").find(row => row.value.part.value.bounds);
        const part = projection.value.part.value;
        assert.equal(body.expression(part.selector).name, "call");
        assert.equal(body.named("call").length, 1);
        checkMeasurement(api, body, body.event(part.bounds), projection.value.base, part.selector);
    });

    test("insertion retains its index through the last argument and measures its receiver once", () => {
        const api = client();
        const body = compile(`
function value(i: mut<uint32>): int32 { i += 1; return 4; }
export function run(xs: mut<int32[]>, i: mut<uint32>): void { xs.insert(i, value(i)); }`)();
        const insert = body.named("call").find(row => row.value.inputs.length === 3);
        const [base, index, value] = insert.value.inputs;
        assert.equal(body.expression(value).name, "call");
        const checks = insert.events.filter(event => event.check !== null);
        assert.equal(checks.length, 1);
        checkMeasurement(api, body, checks[0], base, index);
    });

    test("an indexed loan retains its selector and the bound belongs to its projection", () => {
        const api = client();
        const body = compile(`
function get(n: int32): int32 { return n; }
export function run(xs: int32[], i: uint32): int32 { return get(xs[i]); }`)();
        const input = body.named("call")[0].value.inputs[0];
        const projection = body.expression(input);
        assert.equal(projection.name, "projection");
        const element = projection.value.part.value;
        assert.equal(body.expression(element.selector).name, "read");
        const check = body.event(element.bounds);
        assert.ok(check.check);
        checkMeasurement(api, body, check, projection.value.base, element.selector, "i");
        assert.ok(api.hasFailure(check));
        assert.equal(projection.events.filter(event => event.check !== null).length, 1);
        assert.ok(input.selectors.length > 0 || body.place(input)?.path.length > 0);
        assert.notDeepEqual(input.observe, input.handoff);
    });
}

export function declarationReads(compile, client) {
    test("a test uses the original union even if a different use needs the subset", () => {
        const api = client();
        const select = compile(`
        class A { n: int32; constructor(n: int32) { this.n = n; } }
        class B { n: int32; constructor(n: int32) { this.n = n; } }
        class C { n: int32; constructor(n: int32) { this.n = n; } }
        class D { n: int32; constructor(n: int32) { this.n = n; } }
        class Box { value: A | B | C; constructor(value: owned<A | B | C>) { this.value = move(value); } }
        export function subset(x: A | B): boolean { return is<A>(x); }
        export function only(x: A | B | C): boolean {
            if (is<C>(x)) return false;
            return is<A>(x);
        }
        export function deliver(x: A | B | C): boolean {
            if (is<C>(x)) return false;
            return subset(x);
        }
        export function stored(x: A | B | C, y: A | B): boolean {
            if (is<C>(x)) return false;
            return is<A>(x) && is<B>(y);
        }
        export function many(x: A | B | C | D | null): int32 {
            if (x === null) return 0;
            if (is<A>(x)) return x.n;
            if (is<B>(x)) return x.n;
            return is<C>(x) ? x.n : x.n;
        }
        export function field(box: Box): boolean {
            return !is<C>(box.value) && is<A>(box.value);
        }
    `);
        function subjects(body, expected = "Read") {
            return body.expressions
                .filter(e => api.variantExpression(e.row.kind) === "TypeTest")
                .map(test => {
                    const input = body.expression(test.value.value);
                    assert.equal(api.variantExpression(input.row.kind), expected);
                    return input.row.type.position;
                });
        }
        function layouts(body) {
            return body.sample.selection.facts.demand
                .filter(d => d.reason === "Type")
                .map(d => d.subject.value.position);
        }
        const [subset] = subjects(select("subset"));
        assert.ok(Number.isInteger(subset));
        const only = select("only");
        const [whole, after] = subjects(only);
        assert.notEqual(whole, subset);
        assert.equal(after, whole);
        assert.ok(layouts(only).includes(whole));
        assert.ok(!layouts(only).includes(subset));
        const deliver = select("deliver");
        assert.ok(layouts(deliver).includes(subset));
        assert.ok(deliver.expressions.some(e => e.row.type.position === subset));
        const stored = select("stored");
        assert.deepEqual(subjects(stored), [whole, whole, subset]);
        assert.equal(layouts(stored).filter(t => t === subset).length, 1);
        const many = select("many");
        const tests = subjects(many);
        // The null guard is a type test as well as the three named cases.
        assert.equal(tests.length, 4);
        assert.equal(new Set(tests).size, 1);
        assert.ok(!layouts(many).includes(whole));
        assert.deepEqual(subjects(select("field"), "Projection"), [whole, whole]);
    });

    test("value-only records and union arms can keep a single read of the original", () => {
        const api = client();
        const select = compile(`
            class Tag implements Copy { text: string; constructor(t: string) { this.text = t; } }
            class Box { tag: Tag; constructor(t: string) { this.tag = new Tag(t); } }
            @reference class Ref { tag: Tag; constructor(t: string) { this.tag = new Tag(t); } }
            function matches(t: Tag): boolean { return t.text === "name"; }
            export function field(input: Box): boolean {
                const saved = input.tag;
                return matches(saved);
            }
            export function chain(input: Box): boolean {
                const saved = input.tag;
                const next = saved;
                return matches(next);
            }
            type Row = { tag: Tag, code: int32 };
            export function record(input: Row): boolean {
                const saved = input;
                return matches(saved.tag);
            }
            export function option(input: Tag | null): boolean {
                const saved = input;
                return saved === null;
            }
            export function indirect(input: Ref): boolean {
                const saved = input.tag;
                return matches(saved);
            }
            export function indexed(rows: Tag[], i: uint32): boolean {
                const saved = rows[i];
                return matches(saved);
            }
            export function widened(input: Box): boolean {
                const saved: Tag | null = input.tag;
                return saved !== null;
            }
            export function returned(input: Box): Tag {
                const saved = input.tag;
                return saved;
            }
        `);
        for (const name of ["field", "chain", "record", "option", "indirect", "indexed", "widened", "returned"]) {
            const body = select(name);
            const declarations = body.named("declare");
            assert.equal(declarations.length, name === "chain" ? 2 : 1, name);
            for (const row of declarations) {
                const binding = api.bindingAt(body.sample, row.value.binding);
                const loan = ["field", "chain", "record", "option"].includes(name);
                assert.equal(binding.lendInitial, loan, name + " " + binding.name);
                if (loan) {
                    assert.equal(api.variantAccess(row.value.initial.access), "CopyValue", name);
                }
            }
        }
    });

    test("dependent declaration loans protect an owning call across a loop and a failed call", () => {
        const api = client();
        const select = compile(`
            class Tag implements Copy { text: string; constructor(t: string) { this.text = t; } }
            function consume(x: owned<Tag>): boolean {
                if (x.text === "bad") throw new Error("bad");
                return true;
            }
            function read(x: Tag): boolean { return x.text === "ok"; }
            export function loop(s: string, n: int32): boolean {
                const owner = new Tag(s);
                const saved = owner;
                const again = saved;
                for (let i: int32 = 0; i < n; i += 1) {
                    if (!consume(owner)) return false;
                    if (!read(again)) return false;
                }
                return true;
            }
            export function failed(s: string): boolean {
                const owner = new Tag(s);
                const saved = owner;
                const again = saved;
                try { return consume(owner); } catch { return read(again); }
            }
            export function escape(input: Tag): Tag {
                const saved = input;
                const again = saved;
                return again;
            }
            export function taken(s: string): boolean {
                const owner = new Tag(s);
                const saved = owner;
                return consume(move(owner)) && read(saved);
            }
        `);
        for (const name of ["loop", "failed", "escape", "taken"]) {
            const body = select(name);
            const declared = body.named("declare").map(x => x.value);
            const locals = declared.filter(d =>
                ["saved", "again"].includes(api.bindingAt(body.sample, d.binding).name),
            );
            assert.equal(locals.length, name === "taken" ? 1 : 2, name);
            for (const d of locals) {
                const binding = api.bindingAt(body.sample, d.binding);
                if (name === "escape" && binding.name === "saved") {
                    continue;
                }
                assert.equal(binding.lendInitial, name === "loop" || name === "failed", name + " " + binding.name);
                if (binding.lendInitial) {
                    assert.equal(api.variantAccess(d.initial.access), "CopyValue", name);
                }
            }
            if (name === "loop" || name === "failed") {
                const call = body.named("call").find(x => x.value.inputs[0]?.mode.access.label === "Value");
                assert.ok(call, name);
                assert.equal(api.variantAccess(call.value.inputs[0].access), "CopyValue", name);
            }
        }
    });

    test("a declaration held across suspension keeps its independent aggregate", () => {
        const api = client();
        const body = compile(
            `
            class Tag implements Copy { text: string; constructor(t: string) { this.text = t; } }
            async function wait(): Task<boolean> { return true; }
            export async function run(input: Tag): Task<boolean> {
                const saved = input;
                return await wait() && saved.text === "ok";
            }`,
            (client, project) => {
                addExecutor(client, project);
                addFrame(client, project);
            },
        )();
        const declarations = body.named("declare");
        assert.equal(declarations.length, 1);
        assert.equal(api.bindingAt(body.sample, declarations[0].value.binding).lendInitial, false);
    });

    test("a local loan keeps the original place through its last observation", () => {
        const api = client();
        const select = compile(`
            class Request {
                value: string;
                constructor(s: string) { this.value = s; }
            }
            function copyOf(s: string): string { return s; }
            function equal(s: string, other: string): boolean { return s === other; }
            function retain(s: string): borrow<string, s> { return s; }
            export function copies(request: Request): boolean {
                const wrapper = request.value;
                return equal(copyOf(wrapper), wrapper);
            }
            export function ownedRoot(s: string): boolean {
                const owner = new Request(s);
                const wrapper = owner.value;
                const saved = copyOf(owner.value);
                return saved === wrapper;
            }
            export function whole(s: string): boolean {
                const owner = copyOf(s);
                const wrapper = owner;
                return wrapper === "ok";
            }
            export function temporary(s: string): boolean {
                const wrapper = new Request(s).value;
                return wrapper === "ok";
            }
            export function storage(request: Request): boolean {
                const wrapper = request.value;
                const ref: borrow<string> = retain(wrapper);
                return ref === "ok";
            }
            export function change(s: string): boolean {
                let owner = new Request(s);
                const wrapper = owner.value;
                owner.value = "later";
                return wrapper === "ok";
            }
        `);
        for (const name of ["copies", "ownedRoot", "whole", "temporary", "storage", "change"]) {
            const body = select(name);
            const item = body
                .named("declare")
                .map(x => x.value)
                .find(d => api.bindingAt(body.sample, d.binding).name === "wrapper");
            const expected = ["copies", "ownedRoot", "whole"].includes(name);
            assert.equal(api.bindingAt(body.sample, item.binding).lendInitial, expected, name);
            if (expected) {
                assert.equal(api.variantAccess(item.initial.access), "CopyValue", name);
            }
        }
    });

    test("only read uses of a stable input permit a local text loan", () => {
        const api = client();
        const select = compile(`
            class Request {
                value: string;
                constructor(value: string) { this.value = value; }
            }
            function same(s: string): boolean { return s === "ok"; }
            export function repeated(request: Request, b: boolean): boolean {
                const wrapper = request.value;
                if (b) return same(wrapper);
                return wrapper === "no";
            }
            export function joined(request: Request): string {
                const wrapper = request.value;
                return "found " + wrapper;
            }
            export function direct(name: string): boolean {
                const wrapper = name;
                return wrapper === "none";
            }
            export function sent(request: Request, yes: boolean): string {
                const wrapper = request.value;
                if (yes) return wrapper;
                return "empty";
            }
            export function changed(request: mut<Request>): boolean {
                const wrapper = request.value;
                request.value = "after";
                return wrapper === "before";
            }
            export function reassigned(request: Request): boolean {
                let wrapper = request.value;
                wrapper = "after";
                return wrapper === "before";
            }
            export function captured(request: Request): boolean {
                const wrapper = request.value;
                const check = (): boolean => wrapper === "test";
                return check();
            }
            export function constant(): boolean {
                const wrapper = "ok";
                return wrapper === "test";
            }
        `);
        for (const name of ["repeated", "joined", "direct", "sent", "changed", "reassigned", "captured", "constant"]) {
            const body = select(name);
            const declaration = body.named("declare")[0].value;
            const local = api.bindingAt(body.sample, declaration.binding);
            assert.equal(local.name, "wrapper");
            const loan = ["repeated", "joined", "direct"].includes(name);
            assert.equal(local.lendInitial, loan, name);
            assert.equal(local.storage.readOnlyInput, false, name);
            if (loan) {
                assert.equal(api.variantAccess(declaration.initial.access), "CopyValue", name);
                assert.ok(body.place(declaration.initial));
            }
        }
    });
}
