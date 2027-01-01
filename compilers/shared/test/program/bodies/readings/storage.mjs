import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { selection } from "../readings.mjs";

export function inputReplacement(api) {
    const source = `
        class Pair {
            left: int32;
            constructor(value: int32) { this.left = value; }
        }
        function change(value: mut<int32>): void { value = 7; }
        function forward(value: mut<int32>): void { change(value); }
        export function run(first: mut<int32>, second: mut<Pair>, third: mut<int32>): void {
            forward(first);
            forward(second.left);
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    for (const name of ["change", "forward", "run"]) {
        const body = api.textBody(selected, name, null);
        const replaces = body.signature.parameters.map(id => api.textBinding(body, id.position).storage.replacesInput);
        assert.deepEqual(replaces, name === "run" ? [true, false, false] : [true], name);
    }
}

export function captureWrites(api) {
    for (const mutate of [false, true]) {
        const source = `
            export function run(): int32 {
                let n: int32 = 1;
                let f = move((): int32 => { ${mutate ? "n += 1;" : ""} return n; });
                n = 10;
                return f() * 100 + f() * 10 + n;
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        assert.deepEqual(api.captureMutability(selected), [mutate]);
    }
}

export function captureSharing(api) {
    for (const order of ["only", "first", "last"]) {
        const copied = "const f = move((): int32 => n);";
        const lent = "const g = (): int32 => n;";
        const source = `
            export function run(): int32 {
                let n: int32 = 1;
                ${order === "first" ? lent : ""}
                ${copied}
                ${order === "last" ? lent : ""}
                const old = ${order === "only" ? "0" : "g()"};
                n = 5;
                return f() * 10 + n + old;
            }
        `;
        const plan = selection(api, { library: true, source }, "run");
        const body = api.textBody(plan, "run", null);
        const { storage } = body.bindings.find(binding => binding.name === "n");
        const sharing = order !== "only";
        assert.equal(storage.captured, sharing, order);
        assert.equal(storage.changedAfterCapture, sharing, order);
        assert.equal(storage.sharedCell, sharing, order);
    }
}

export function narrowedAddress(api) {
    const source = `
        class Box {
            n: int32 | null;
            constructor(n: int32) { this.n = n; }
        }
        function next(n: mut<int32>): int32 { n += 1; return n; }
        function forward(value: mut<int32 | null>): void { if (value !== null) { next(value); } }
        export function run(): int32 {
            let x: int32 | null = 7;
            let y: int32 | null = 8;
            let box = new Box(9);
            forward(y);
            if (box.n !== null) { next(box.n); }
            if (x !== null) { next((x)); return x; }
            return 0;
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    for (const [name, expected] of Object.entries({ x: true, y: true, box: false })) {
        assert.equal(body.bindings.find(item => item.name === name).storage.addressRequired, expected, name);
    }
    const target = api.textBody(selected, "forward", null);
    assert.equal(api.textBinding(target, target.signature.parameters[0].position).storage.replacesInput, true);
}

function exchangeAddresses(api) {
    const source = `
        function write(value: mut<int32>): void { value = 7; }
        function exchange(value: mut<int32>): int32 { return replace(value, 2); }
        export function run(n: int32): int32 {
            let local = n;
            let alsoLent = n;
            let forwarded = n;
            const old = replace(local, 2);
            const second = replace(alsoLent, 2);
            write(alsoLent);
            const third = exchange(forwarded);
            return old + local + second + alsoLent + third + forwarded;
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    for (const [name, address] of Object.entries({ local: false, alsoLent: true, forwarded: true })) {
        const binding = body.bindings.find(item => item.name === name);
        assert.equal(binding.storage.addressRequired, address, name);
    }
    const exchange = api.textBody(selected, "exchange", null);
    const input = api.textBinding(exchange, exchange.signature.parameters[0].position);
    assert.equal(input.storage.replacesInput, true);
    assert.equal(input.storage.addressRequired, true);
}

export function mutableAddresses(api) {
    exchangeAddresses(api);
    const source = `
        class Box {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        function edit(value: mut<Box>): void { value.n += 1; }
        function replace(value: mut<Box>): void { value = new Box(10); }
        function forward(x: mut<Box>, y: mut<Box>): void { edit(x); replace(y); }
        export function run(): int32 {
            let direct = new Box(1);
            let changed = new Box(2);
            let replaced = new Box(3);
            let whole = new Box(4);
            edit(direct);
            forward(changed, replaced);
            replace(whole);
            return direct.n + changed.n + replaced.n + whole.n;
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    for (const [name, address] of Object.entries({ direct: false, changed: false, replaced: true, whole: true })) {
        const binding = body.bindings.find(item => item.name === name);
        assert.equal(binding.storage.addressRequired, address, name);
    }
    const forwarded = api.textBody(selected, "forward", null);
    const inputs = forwarded.signature.parameters.map(id => api.textBinding(forwarded, id.position).storage);
    assert.deepEqual(
        inputs.map(item => item.replacesInput),
        [false, true],
    );
    assert.deepEqual(
        inputs.map(item => item.addressRequired),
        [false, true],
    );
}

export function indirectAddresses(api) {
    const signature = "(x: mut<int32 | null>) => void";
    function binding(selected, name, local) {
        const body = api.textBody(selected, name, null);
        return body.bindings.find(item => item.name === local).storage;
    }
    const open = `
        class Box { n: int32 | null; constructor() { this.n = 1; } }
        function change(x: mut<int32 | null>): void {}
        export function run(fn: ${signature}, x: mut<int32 | null>): int32 {
            let a: int32 | null = 8;
            let b: int32 | null = 7;
            let box = new Box();
            fn(a);
            fn(x);
            fn(box.n);
            change(b);
            return 1;
        }
    `;
    const selected = selection(api, { library: true, source: open }, "run");
    assert.equal(binding(selected, "run", "a").addressRequired, true);
    assert.equal(binding(selected, "run", "x").addressRequired, true);
    assert.equal(binding(selected, "run", "x").replacesInput, true);
    assert.equal(binding(selected, "run", "box").addressRequired, false);
    assert.equal(binding(selected, "run", "b").addressRequired, false);
    assert.equal(binding(selected, "change", "x").replacesInput, false);

    const forward = `function call(fn: ${signature}, y: mut<int32 | null>): void { fn(y); }`;
    const body = "let a: int32 | null = 8; call(g, a); return 1;";
    for (const [supplier, write] of [
        ["open", true],
        ["closed", false],
        ["closed", true],
    ]) {
        const external = supplier === "open";
        const type = `(${signature}) & Send`;
        const source = `
            ${forward}
            function change(x: mut<int32 | null>): void { ${write ? "x = 9;" : ""} }
            export function run(${external ? "g: " + type : ""}): int32 {
                ${external ? "" : "const g: " + type + " = change;"}
                ${body}
            }
        `;
        const root = selection(api, { library: true, source }, "run");
        // The callback takes a location even when its only supplier never writes.
        assert.equal(binding(root, "run", "a").addressRequired, true, source);
        assert.equal(binding(root, "call", "y").addressRequired, true, source);
        if (!external) {
            const supplier = binding(root, "change", "x");
            assert.equal(supplier.addressRequired, true, source);
            assert.equal(supplier.replacesInput, write, source);
        }
        assert.equal(binding(root, "call", "y").replacesInput, write, source);
    }
}

export function retainedAddresses(api) {
    for (const replace of [false, true]) {
        const source = `
            class Log { n: int32; constructor() { this.n = 0; } }
            class Mark {
                log: mut<Log, log>;
                constructor(log: mut<Log>) { this.log = log; }
                @drop end(this: mut<Mark>): void {
                    ${replace ? "this.log = new Log();" : "this.log.n = this.log.n * 10 + 1;"}
                }
            }
            function work(log: mut<Log>, q: boolean): void {
                const a = new Mark(log);
                if (q) { throw new Error("x"); }
            }
            export function f(q: boolean): int32 {
                let log = new Log();
                try { work(log, q); log.n = log.n * 10 + 2; }
                catch { log.n = log.n * 10 + 3; }
                finally { log.n = log.n * 10 + 4; }
                return log.n;
            }
        `;
        const selected = selection(api, { library: true, source }, "f");
        const work = api.textBody(selected, "work", null);
        const first = api.textStatement(work, work.root).kind.value.children[0];
        const initial = api.textStatement(work, first).kind.value.initial;
        const call = api.textExpression(work, initial.expression).kind.value;
        const constructor = api.textInstance(selected, call.target.target.value);
        assert.equal(constructor.definition.name, "constructor");
        for (const body of [api.textBody(selected, "f", null), work, constructor]) {
            const binding = body.bindings.find(item => item.name === "log");
            assert.equal(binding.storage.addressRequired, replace, body.definition.name);
            assert.equal(binding.storage.replacesInput, body.definition.name !== "f" && replace, body.definition.name);
        }
        const drop = api.textMethod(selected, "end", null);
        const receiver = api.textBinding(drop, drop.signature.receiver.position).storage;
        assert.equal(receiver.addressRequired, false);
        assert.equal(receiver.replacesInput, false);
    }
}

export function returnedAddresses(api) {
    for (const replace of [false, true]) {
        const source = `
            class Log { n: int32; constructor() { this.n = 0; } }
            function lend(log: mut<Log>): mut<Log, log> { return log; }
            export function run(): int32 {
                let local = new Log();
                let saved: mut<Log> = lend(local);
                ${replace ? "saved = new Log();" : "saved.n += 1;"}
                return saved.n;
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const lend = api.textBody(selected, "lend", null);
        const input = api.textBinding(lend, lend.signature.parameters[0].position).storage;
        assert.equal(input.escapes, true);
        assert.equal(input.addressRequired, replace);
        assert.equal(input.replacesInput, replace);
        const body = api.textBody(selected, "run", null);
        for (const name of ["local", "saved"]) {
            const binding = body.bindings.find(item => item.name === name);
            assert.equal(binding.storage.addressRequired, replace, name);
        }
    }
}

export function capturedAddress(api) {
    for (const passed of [false, true]) {
        const source = `
            function addOne(n: mut<int32>): void { n += 1; }
            export function run(): int32 {
                let total: int32 = 0;
                let add = (): void => { ${passed ? "addOne(total);" : "total += 1;"} };
                add();
                return total;
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const total = body.bindings.find(binding => binding.name === "total");
        assert.equal(total.storage.captured, true);
        assert.equal(total.storage.addressRequired, passed);
    }
}

function syntheticFlags(plan, lexical, count) {
    const regions = plan.regions.filter(region => region !== null && region.initial.length > 0);
    assert.equal(regions.length, 1);
    const region = regions[0];
    assert.ok(!lexical.includes(region.scope.position));
    assert.equal(region.initial.length, count);
    for (const { guard, value } of region.initial) {
        assert.deepEqual(guard.scope, region.scope);
        assert.equal(value, false);
        const same = bit => bit.scope.position === guard.scope.position && bit.position === guard.position;
        assert.ok(
            plan.entries.some(entry => entry.sample.some(same)),
            "guard sampled before cleanup",
        );
        const updates = plan.entries.flatMap(entry => entry.changes).filter(change => same(change.guard));
        assert.ok(
            updates.some(update => update.value),
            "guard set when the duty becomes live",
        );
    }
}

export function syntheticActivation(api) {
    const suspended = `
        import { later } from "./turn";
        class C { n: int32; constructor() { this.n = 6; } }
        async function w(): Task<int32> { await later(); return 1; }
        function two(a: C, b: int32): int32 { return a.n + b; }
        async function f(b: boolean): Task<int32> { return two(b ? new C() : new C(), await w()); }
        export async function run(): Task<int32> {
            const a = await f(true);
            const b = await f(false);
            return a + b;
        }
    `;
    const task = selection(api, { library: true, source: suspended, turn: true }, "run");
    const f = api.textBody(task, "f", null);
    const root = api.textStatement(f, f.root).kind.value;
    const none = api.textCleanup(f);
    const all = api.textFullCleanup(f);
    assert.ok(none.regions.every(region => region === null));
    assert.ok(none.entries.every(entry => entry.changes.length === 0 && entry.sample.length === 0));
    syntheticFlags(all, [root.scope.position], 2);

    const generator = `
        function* steps(): Sequence<int32> {
            try { yield 1; yield 2; } finally { throw new Error("close"); }
        }
        function bad(): void { for (const x of steps()) { break; } }
        function f(): void { try { bad(); } finally { throw new Error("again"); } }
        export function run(n: int32): int32 {
            let k: int32 = n;
            try { try { f(); } finally { k += 10; } }
            catch (e) { return e.message === "again" ? k + 1 : k + 2; }
            return k;
        }
    `;
    const selected = selection(api, { library: true, source: generator }, "run");
    const bad = api.textBody(selected, "bad", null);
    const outer = api.textStatement(bad, bad.root).kind.value;
    const loop = api.textStatement(bad, outer.children[0]).kind.value;
    const inner = api.textStatement(bad, loop.body).kind.value;
    for (const plan of [api.textCleanup(bad), api.textFullCleanup(bad)]) {
        syntheticFlags(plan, [outer.scope.position, inner.scope.position], 1);
        assert.ok(
            plan.entries.some(entry => entry.changes.some(change => !change.value)),
            "clear on exhaustion",
        );
    }
}

export function displacedStorage(api) {
    const source = readFileSync(
        new URL("../../../cases/corpus/interfaces/mutable-place/store-through-loan.ts", import.meta.url),
        "utf8",
    );
    const duties = plan =>
        [
            ...plan.generals.flatMap(g => g.steps.map(step => step.value.work)),
            ...plan.regions.flatMap(r => (r?.form.value.ends ?? []).map(item => item.work)),
        ].filter(Boolean);
    const ends = plan =>
        duties(plan)
            .filter(work => api.variantWork(work) === "EndValue" && work.value.storageOnly)
            .map(work => work.value);
    const path = end => end.value.path.map(part => api.variantComponent(part));
    for (const [entry, name, parts] of [
        ["direct", "direct", []],
        ["field", "field", ["FieldPath"]],
        ["loan", "loan", ["Deref"]],
        ["field", "input", ["Deref", "FieldPath"]],
    ]) {
        const selected = selection(api, { library: true, source }, entry);
        const body = api.textBody(selected, name, null);
        const full = api.textFullCleanup(body);
        const original = api.textCleanup(body);
        let type;
        if (parts.length === 0) {
            const release = duties(full).find(work => api.variantWork(work) === "ReleaseStorage");
            assert.ok(release, name);
            type = api.textBinding(body, release.value.binding.position).type.position;
        } else {
            const matching = ends(full).filter(end => path(end).length === parts.length);
            assert.deepEqual(matching.map(path), [parts], name);
            type = matching[0].type.position;
        }
        const size = 2 + Math.max(type, ...ends(full).map(end => end.type.position));
        assert.deepEqual(api.textLoanCleanup(body, size, null), original, name);
        assert.deepEqual(api.textLoanCleanup(body, size, size - 1), original, name);
        const projected = api.textLoanCleanup(body, size, type);
        if (!parts.includes("Deref")) {
            assert.deepEqual(projected, original, name);
        } else {
            assert.deepEqual(ends(original), [], name);
            assert.deepEqual(ends(projected).map(path), [parts], name);
            assert.ok(!duties(projected).some(work => api.variantWork(work) === "ReleaseStorage"), name);
        }
    }
}

export function projectedChanges(api) {
    const source = `
        type reference = boolean;
        @reference class Link {}
        function same(a: Link, b: Link): reference { return a === b; }
        export function run(): boolean {
            const link = new Link();
            const alias: borrow<Link> = link;
            return same(alias, link) && !same(link, new Link());
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    const none = api.textCleanup(body);
    const all = api.textFullCleanup(body);
    assert.ok(none.regions.every(region => region === null));
    assert.ok(none.entries.every(entry => entry.changes.length === 0 && entry.sample.length === 0));
    const setters = all.entries.filter(entry => entry.changes.some(change => change.value));
    assert.ok(setters.length > 0);
    for (const entry of setters) {
        const omitted = none.entries[entry.key.position];
        assert.deepEqual(entry.key, omitted.key);
        for (const change of entry.changes) {
            const region = all.regions[change.guard.scope.position];
            assert.ok(region.initial.some(bit => bit.guard.position === change.guard.position));
        }
    }
}

export function entryHomes(api) {
    const source = `
        async function tick(): Task<int32> { return 2; }
        export async function run(left: int32, items: owned<int32[]>, right: uint32): Task<int32> {
            const local = left;
            const extra = await tick();
            return left + items[right] + local + extra;
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    const { parameters, homes } = body.signature;
    assert.deepEqual(
        homes.map(pair => pair.input),
        [parameters[0], parameters[2]],
    );
    assert.equal(new Set(homes.map(pair => pair.home.position)).size, 2);
    for (const { input, home } of homes) {
        assert.equal(home.owner.serial, body.owner.serial);
        assert.notEqual(home.position, input.position);
        const from = api.textBinding(body, input.position);
        const to = api.textBinding(body, home.position);
        assert.equal(to.name, from.name);
        assert.equal(from.storage.readOnlyInput, false);
        assert.equal(to.storage.readOnlyInput, false);
        assert.equal(to.storage.suspended, true);
        assert.equal(to.mode.access.label, "Value");
    }
}

export function narrowedArms(api) {
    const source = `
        class A { n: int32; constructor(n: int32) { this.n = n; } }
        class B { n: int32; constructor(n: int32) { this.n = n; } }
        export function choose(x: A | B): int32 { return is<A>(x) ? x.n : x.n; }
        export function both(x: int32 | null): boolean { return x !== null && x > 0; }
        export function either(x: int32 | null): boolean { return x === null || x > 0; }
        export function inverted(x: A | B): int32 { if (!is<A>(x)) return 0; return x.n; }
        export function chain(x: A | B | null): int32 {
            if (x === null || is<B>(x)) return 0;
            return x.n;
        }
        export function andTrue(x: A | B | null): int32 {
            if (x !== null && !is<B>(x)) return x.n;
            return 0;
        }
        export function orTrue(x: A | B | null): int32 {
            if (x === null || is<B>(x)) {
                const result = x === null ? 0 : x.n;
                return result;
            }
            return x.n;
        }
        export function andFalse(x: A | B | null): int32 {
            if (x !== null && !is<B>(x)) return 0;
            return x === null ? 1 : x.n;
        }
        export function successive(x: A | B | null): int32 {
            if (x === null) return 0;
            if (is<A>(x)) return 1;
            return x.n;
        }
        export function oneSide(x: A | B, flag: boolean): int32 {
            if (is<A>(x) || flag) {
                // Both nested arms exit, without a direct sibling exit.
                // Only the outer disjunction is available to the writer.
                if (is<B>(x)) {
                    if (flag) return 0;
                    else return 1;
                }
                return x.n;
            }
            return 0;
        }
        export function replaced(input: owned<A | B | null>): int32 {
            let x: A | B | null = move(input);
            if (x === null || is<B>(x)) {
                x = new B(2);
                return is<B>(x) ? x.n : 0;
            }
            return 0;
        }
        export function local(value: int32 | null): int32 {
            const x = value;
            if (x === null) return 0;
            return x;
        }
        export function changed(value: int32 | null): int32 {
            let x: int32 | null = value;
            if (x === null) return 0;
            x = 5;
            return x;
        }
        class Envelope {
            op: A | B;
            constructor(op: owned<A | B>) { this.op = move(op); }
        }
        export function selected(x: Envelope | B): int32 {
            if (is<Envelope>(x) && is<A>(x.op)) {
                return x.op.n;
            }
            return 0;
        }
        export function changedArm(input: owned<Envelope | B>): int32 {
            let x: Envelope | B = move(input);
            if (is<Envelope>(x) && is<A>(x.op)) {
                const n = x.op.n;
                x.op = new A(2);
                return n;
            }
            return 0;
        }
        export function changedRoot(input: owned<Envelope | B>): int32 {
            let x: Envelope | B = move(input);
            if (is<Envelope>(x) && is<A>(x.op)) {
                const n = x.op.n;
                x = new B(2);
                return n;
            }
            return 0;
        }
        export function labels(items: int32[] | null): int32 {
            if (items === null) return 0;
            let sum: int32 = 0;
            for (let i: uint32 = 0; i < items.len(); i += 1) {
                sum += items[i];
            }
            return sum;
        }
        export function steps(x: int32 | null): int32 {
            if (x === null) return 0;
            let sum: int32 = 0;
            for (let i: int32 = x; i < 4; i += x) {
                if (i === 2) continue;
                sum += x;
            }
            return sum;
        }
        export function nestedLoops(x: int32 | null, values: int32[]): int32 {
            let sum: int32 = 0;
            if (x !== null) {
                for (const value of values) {
                    let i: int32 = 0;
                    while (i < value) {
                        sum += x;
                        i += 1;
                    }
                }
            }
            return sum;
        }
        export function guardedTry(x: int32 | null, fail: boolean): int32 {
            if (x === null) return 0;
            let sum: int32 = 0;
            try {
                if (fail) throw new Error("failed");
                sum += x;
            } catch (error) {
                sum += x;
            } finally {
                sum += x;
            }
            return sum + x;
        }
        export function changedTry(value: int32 | null): int32 {
            let x: int32 | null = value;
            if (x === null) return 0;
            try { return x; } finally { x = 1; }
        }
        export function nestedTry(x: int32 | null): int32 {
            if (x === null) return 0;
            let sum: int32 = 0;
            try {
                for (let i: uint32 = 0; i < 2; i += 1) {
                    try { sum += x; } finally { sum += 1; }
                }
            } finally { sum += 2; }
            return sum;
        }
        export function backEdge(input: int32 | null): int32 {
            let x: int32 | null = input;
            if (x === null) return 0;
            let sum: int32 = 0;
            for (let i: uint32 = 0; i < 3; i += 1) {
                sum += x;
                x = 5;
            }
            return sum;
        }
        export function unrelated(x: int32 | null, y: int32 | null): int32 {
            if (x === null) return 0;
            if (y === null) return 1;
            return x;
        }
        export function run(): int32 {
            const a = new A(4);
            const y = both(1) && either(1);
            andTrue(a); orTrue(a); andFalse(a); successive(a); oneSide(a, y); replaced(new B(3));
            selected(new Envelope(new A(1)));
            changedArm(new Envelope(new A(1)));
            changedRoot(new Envelope(new A(1)));
            labels([1, 2]); steps(1); nestedLoops(2, [1, 3]); backEdge(1);
            guardedTry(4, y); changedTry(1); nestedTry(5);
            return choose(a) + inverted(a) + chain(a) + local(1) + changed(1) + unrelated(1, y ? 1 : null);
        }
    `;
    const chosen = selection(api, { library: true, source }, "run");
    function check(name, kind, expected) {
        const body = api.textBody(chosen, name, null);
        const expressions = body.rows.expressions;
        const test =
            kind === "Branch"
                ? body.rows.statements.find(s => api.variantStatement(s.kind) === kind)
                : expressions.find(e => api.variantExpression(e.kind) === kind);
        const decision = (test.kind.value.test ?? test.kind.value.left).decision;
        assert.ok(decision, name);
        const links = [];
        for (const row of expressions) {
            if (
                api.variantExpression(row.kind) === "Projection" &&
                api.variantPart(row.kind.value.part) === "ArmValue"
            ) {
                links.push(row.narrowing);
            } else {
                assert.equal(row.narrowing, null, name);
            }
        }
        assert.deepEqual(
            links,
            expected.map(taken => (taken === null ? null : { decision, taken })),
            name,
        );
    }
    check("choose", "Conditional", [true, false]);
    check("both", "ShortCircuit", [true]);
    check("either", "ShortCircuit", [false]);
    check("inverted", "Branch", [false]);
    check("chain", "Branch", [false]);
    check("andTrue", "Branch", [true]);
    check("andFalse", "Conditional", [false]);
    check("oneSide", "Branch", [null]);
    check("replaced", "Conditional", [null, null]);
    for (const name of ["orTrue", "successive"]) {
        const body = api.textBody(chosen, name, null);
        const arms = body.rows.expressions.filter(
            e => api.variantExpression(e.kind) === "Projection" && api.variantPart(e.kind.value.part) === "ArmValue",
        );
        const branches = body.rows.statements.filter(s => api.variantStatement(s.kind) === "Branch");
        const conditional = body.rows.expressions.find(e => api.variantExpression(e.kind) === "Conditional");
        const inner = (conditional ?? branches[1]).kind.value.test.decision;
        assert.ok(inner, name);
        assert.deepEqual(arms[0].narrowing, { decision: inner, taken: false }, name);
        if (name === "orTrue") {
            assert.deepEqual(arms[1].narrowing, { decision: branches[0].kind.value.test.decision, taken: false }, name);
        }
    }
    check("local", "Branch", [false]);
    check("changed", "Branch", [null]);
    check("unrelated", "Branch", [false]);
    // The guard for the length and element is the same. In steps the
    // initializer, step and body inherit it even on a continue. A later
    // write in backEdge rules out reusing the outer test on the next trip.
    check("labels", "Branch", [false, false]);
    check("steps", "Branch", [false, false, false]);
    check("nestedLoops", "Branch", [true]);
    check("backEdge", "Branch", [null]);
    check("guardedTry", "Branch", [false, null, null, false]);
    check("changedTry", "Branch", [null]);
    check("nestedTry", "Branch", [false]);

    // The right test needs the first decision. Both payloads used in
    // the return require the complete conjunction. A write anywhere
    // on the path disqualifies the binding, even one after that use.
    const selected = api.textBody(chosen, "selected", null);
    const branch = selected.rows.statements.find(s => api.variantStatement(s.kind) === "Branch").kind.value;
    const both = api.textExpression(selected, branch.test.expression).kind.value;
    const links = selected.rows.expressions
        .filter(
            e => api.variantExpression(e.kind) === "Projection" && api.variantPart(e.kind.value.part) === "ArmValue",
        )
        .map(e => e.narrowing);
    assert.deepEqual(links, [
        { decision: both.left.decision, taken: true },
        { decision: branch.test.decision, taken: true },
        { decision: branch.test.decision, taken: true },
    ]);
    check("changedArm", "Branch", [null, null, null, null]);
    check("changedRoot", "Branch", [null, null, null]);
}
