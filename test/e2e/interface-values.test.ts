import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected, type CheckedProgram, type CheckedUse, type NodeRef } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const shapes = `
interface Shape { area(): int32; }
class UnitSquare implements Shape { area(): int32 { return 1; } }
class Tile implements Shape { area(): int32 { return 4; } }
function measure<T extends Shape>(s: T): int32 { return s.area(); }
function read(s: Shape): int32 { return s.area(); }
function pick(large: boolean): Shape {
    if (large) return new Tile();
    return new UnitSquare();
}
const large = comptime(read(pick(true)));
const small = comptime(read(pick(false)));
export function main(): void {
    measure(new Tile());
    measure(new UnitSquare());
    measure<Shape>(pick(true));
    read(pick(false));
}
`;

function accepted() {
    const outcome = check(shapes);
    assert.equal(outcome.kind(), Accepted);
    return outcome.program();
}

function receiver(program: CheckedProgram, method: CheckedUse) {
    const fn = program.entry(method.entry()).value();
    const { child } = observe(program);
    const node = child(child(fn.body(), 0), 0);
    return program.use(node, fn.context()).value();
}

test("two direct implementations, a symbolic requirement and a forwarded interface stay separate", () => {
    const program = accepted();
    const { child, item, use } = observe(program);
    const body = program.entry(program.root().entry()).value().body();
    const call = (index: number) => use(child(child(body, index), 0));
    const req = use(child(item(0), 1)).declaration();
    for (const order of [[0, 1], [1, 0]]) {
        for (const index of order) {
            const invocation = call(index);
            const selected = receiver(program, invocation);
            assert.equal(selected.endpoint(), "SourceEndpoint");
            assert.ok(selected.declaration().same(req));
            const entry = program.entry(selected.entry()).value();
            assert.ok(entry.containingType()?.same(invocation.typeArgument(0)));
            assert.ok(entry.functionNode().same(child(item(2 - index), 2)));
        }
    }
    const site = receiver(program, call(0)).node();
    const contexts = program.contexts(site).value();
    assert.equal(contexts.count(), 4);
    const symbolic = program.use(site, contexts.at(0)).value();
    assert.equal(symbolic.endpoint(), "RequirementEndpoint");
    assert.throws(() => symbolic.entry());
    assert.equal(program.use(site, program.entry(call(3).entry()).value().context()).ok(), false);
    const forwarded = receiver(program, call(2));
    const dynamic = receiver(program, call(3));
    assert.equal(program.contexts(dynamic.node()).value().count(), 1);
    for (const selected of [dynamic, forwarded]) {
        assert.equal(selected.endpoint(), "InterfaceEndpoint");
        assert.ok(selected.declaration().same(req));
        assert.equal(program.type(selected.interfaceType()).value().kind(), "Interface");
        assert.throws(() => selected.entry());
    }
    assert.equal(use(call(2).argumentAt(0)).interfaceDelivery(), null);
    assert.equal(use(item(6)).constant().low(), 4);
    assert.equal(use(item(7)).constant().low(), 1);
});

test("interface delivery has one verified slot for each live supplier and no foreign claim", () => {
    const program = accepted();
    const { child, item, unit, use } = observe(program);
    const other = accepted();
    const peer = observe(other);
    const foreign = peer.use(peer.child(peer.item(0), 1)).declaration();
    const entry = program.entry(use(item(5)).entry()).value();
    const nodes: NodeRef[] = [];
    const all = unit.nodes();
    for (let index = 0; index < all.count(); index += 1) {
        const node = all.at(index);
        const checked = program.use(node, entry.context());
        if (checked.ok() && checked.value().interfaceDelivery() !== null) nodes.push(node);
    }
    assert.equal(nodes.length, 2);
    const req = use(child(item(0), 1)).declaration();
    for (const ordered of [nodes, nodes.slice().reverse()]) {
        for (const node of ordered) {
            const delivery = program.use(node, entry.context()).value().interfaceDelivery();
            assert.ok(delivery);
            assert.ok(delivery.closed());
            assert.equal(delivery.slotCount(), 1);
            assert.ok(delivery.requirementAt(0).same(req));
            const implementation = program.entry(delivery.implementationAt(0)).value();
            assert.ok(implementation.containingType()?.same(delivery.sourceType()));
            assert.ok(program.implementation(delivery.claimHead(), req).value().same(implementation.declaration()));
            assert.equal(program.implementation(delivery.claimHead(), foreign).ok(), false);
            assert.throws(() => delivery.implementationAt(1));
        }
    }
});

test("interface admission needs an explicit matching claim and exact mutable storage", () => {
    const head = shapes.slice(0, shapes.indexOf("function measure"));
    for (const [setup, input, code] of [
        ["class Other { area(): int32 { return 1; } } function take(s: Shape): void {}", "take(new Other())", "CALL03"],
        ["interface Tag<T> {} class Mark implements Tag<string> {} function take(s: Tag<int32>): void {}", "take(new Mark())", "CALL03"],
        // The argument is a valid supplier. Widening its writable storage is the forbidden access.
        ["function take(s: mut<Shape>): void {}", "let t = new Tile(); take(t)", "ACCESS02"],
    ] as const) {
        const text = head + setup + "function run(): void {" + input + ";}" + good;
        const result = check(text);
        assert.equal(result.kind(), Rejected, text);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), code, text);
        assert.ok(issue.span().start() >= text.indexOf(input));
        assert.throws(() => result.program());
    }
});

const boundary = `
interface Value { read(): int32; }
interface Other { read(): int32; }
class Both implements Value, Other { read(): int32 { return 1; } }
`;
test("an exact implementation outranks both claims and two equal interface destinations tie", () => {
    const family = boundary + `
        function pick(n: Value): int32 { return 2; }
        function pick(n: Other): int32 { return 3; }
    `;
    const call = "const result = pick(new Both());";
    const ambiguous = check(family + call + good);
    assert.equal(ambiguous.kind(), Rejected);
    assert.equal(ambiguous.diagnostics().at(0).code(), "CALL04");
    const exact = check(family + "function pick(n: Both): int32 { return 1; }" + call + good);
    assert.equal(exact.kind(), Accepted);
    const { item, use } = observe(exact.program());
    assert.equal(use(item(6)).constant().low(), 1);
});

for (const [label, definitions, expected] of [
    ["concrete self", "interface Bound { same(other: this): boolean; } function f(x: Bound): void {}", "CAP01"],
    ["generic method", "interface Bound { read<T>(n: T): void; } function f(x: Bound): void {}", "CAP01"],
    ["mandatory cleanup", `
        class Ticket implements Value {
            read(): int32 { return 1; }
            @finish done(this: owned<Ticket>): void {}
        }
        function hide(): Value { return new Ticket(); }
    `, "FINISH02"],
    ["borrowed temporary", `
        class View implements Value {
            n: borrow<int32, input>;
            constructor(input: int32) { this.n = input; }
            read(): int32 { return this.n; }
        }
        function hide(input: int32): Value { let local = 2; return new View(local); }
    `, "ORIGIN02"],
] as const) {
    test("an interface value cannot hide " + label, () => {
        const source = boundary + definitions + good;
        const result = check(source);
        assert.equal(result.kind(), Rejected, definitions);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), expected, source.slice(issue.span().start(), issue.span().end()));
        assert.ok(issue.span().start() >= boundary.length);
        assert.throws(() => result.program());
    });
}
