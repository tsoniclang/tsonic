import assert from "node:assert/strict";
import { selection } from "../bodies/readings.mjs";

function assignment(api, source) {
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "f", null);
    const root = api.textStatement(body, body.root);
    const last = api.textStatement(body, root.kind.value.children.at(-1));
    const block =
        api.variantStatement(last.kind) === "Protected" ? api.textStatement(body, last.kind.value.finalizer) : root;
    const store = api.textStatement(body, block.kind.value.children.at(-1));
    assert.equal(api.variantStatement(store.kind), "Store");
    const { replace, install } = store.kind.value;
    const keys = [];
    for (const event of store.events) {
        for (const row of [event.outcomes.value].flat()) {
            if (row.replacement !== null) {
                assert.deepEqual(event.point, replace);
                keys.push(row.replacement);
            }
        }
    }
    assert.ok(keys.length > 0);
    for (const plan of [api.textCleanup(body), api.textFullCleanup(body)]) {
        for (const key of keys) {
            const work = plan.entries[key.position].install;
            assert.deepEqual(work.at, install);
            const root = work.destination.root;
            assert.equal(api.variantRoot(root), "BindingRef");
            assert.equal(api.textBinding(body, root.value.position).name, "y");
        }
    }
}

// A non-failing closed conversion has no exceptional entry into its caller's finally.
export function conversionWaits(compile) {
    for (const [source, operand, canFailForByte] of [
        ["float64", "x", true],
        ["float64", "300.5", true],
        ["float64", "3.7", false],
        ["T", "x", false],
    ]) {
        for (const target of ["uint8", "float32"]) {
            const body = compile(`
                function convert<T extends uint8 | float32>(x: ${source}): T { return T(${operand}); }
                export function run(x: ${source === "T" ? target : source}): ${target} {
                    let result: ${target} = 0;
                    let seen: int32 = 0;
                    try { result = convert<${target}>(x); } finally { seen += 1; }
                    return result;
                }
            `)();
            const region = body.named("protected")[0].value;
            const finalizer = body.statements[region.finalizer.position].value;
            const waits = [body.event(finalizer.fallthrough).outcomes.value].flat();
            assert.equal(waits.length, canFailForByte && target === "uint8" ? 2 : 1, body.source);
        }
    }
}

export function specializedStores(api) {
    // The conversion is an identity for int32, a proper injection for string.
    for (const actual of ["int32", "string"]) {
        for (const initial of ["", " = 0"]) {
            assignment(
                api,
                `
                function f<T>(): void { let y: T | int32${initial}; y = 1; }
                export function run(): void { f<${actual}>(); }
            `,
            );
        }
    }
    assignment(
        api,
        `
        function f<T>(x: int32 | null): void { let y: T | int32 | null = null; y = x; }
        export function run(x: int32 | null): void { f<int32>(x); }
    `,
    );
    assignment(
        api,
        `
        class Token { @drop end(this: mut<Token>): void {} }
        function next(): Token | null { return new Token(); }
        function f<T>(flag: boolean): void {
            let y: T | Token | null = next();
            try { if (flag) { return; } } finally { y = next(); }
        }
        export function run(flag: boolean): void { f<Token>(flag); }
    `,
    );
}

export function presentPayload(api) {
    for (const actual of ["int32", "uint8"]) {
        const source = `
            function f<T extends int32 | uint8>(x: T): T {
                let sum: T = 0;
                const held: T | null = x;
                sum = held ?? x;
                return sum;
            }
            export function run(x: ${actual}): ${actual} { return f(x); }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "f", null);
        const root = api.textStatement(body, body.root);
        const store = api.textStatement(body, root.kind.value.children[2]);
        assert.equal(api.variantStatement(store.kind), "Store");
        const use = store.kind.value.value;
        const payload = api.textExpression(body, use.expression);
        assert.equal(api.variantExpression(payload.kind), "Projection");
        const { part, base } = payload.kind.value;
        assert.equal(api.variantPart(part), "ArmValue");
        assert.deepEqual(part.value.type, payload.type);
        assert.equal(base.decision, null);
        const read = payload.events[use.observe.phase];
        assert.equal(api.phaseName(read.phase), "Observe");
        const arm = payload.events.findIndex(event => api.phaseName(event.phase) === "SelectPlace");
        assert.ok(arm >= 0 && arm < use.observe.phase);
        const subject = api.textExpression(body, base.expression);
        assert.equal(api.variantExpression(subject.kind), "Read");
        assert.notDeepEqual(subject.type, payload.type);
        assert.equal(api.textBinding(body, subject.kind.value.root.value.position).name, "held");
        assert.ok(use.save);
        assert.deepEqual(api.textBinding(body, use.save.position).type, payload.type);
    }
    const source = `
        function f<T extends int32 | uint8>(x: T, n: uint32): T {
            if (n === 0) { return x; }
            let sum: T = 0;
            {
                const held: T | null = is<uint8>(x) ? null : f(x, n / 2);
                sum = held ?? x;
            }
            return sum;
        }
        export function run(x: int32): int32 { return f(x, 1); }
    `;
    selection(api, { library: true, source }, "run");
}

export function statementChoices(api, compile, driver) {
    const body = compile(
        `
        async function post(n: int32): Task<void> {}
        export function run(a: boolean, b: boolean, n: int32 | null): boolean {
            a ? post(1) : (b ? post(2) : post(3));
            null ?? post(4);
            a && (b || a);
            n ?? 2;
            return a && (b || a);
        }`,
        driver,
    )();
    const rows = kind => body.expressions.filter(expr => api.variantExpression(expr.row.kind) === kind);
    const starts = rows("Start");
    assert.equal(starts.length, 4);
    const empty = starts[0].row.type;
    for (const start of starts) {
        assert.ok(start.value.background);
        const call = body.expression(start.value.task);
        assert.equal(call.name, "call");
        assert.notDeepEqual(call.row.type, empty);
    }
    assert.equal(rows("Conditional").length, 2);
    assert.equal(rows("Prefix").length, 1);
    assert.equal(rows("Coalesce").length, 1);
    for (const choice of [...rows("Conditional"), ...rows("Prefix"), ...rows("Coalesce")]) {
        assert.deepEqual(choice.row.type, empty);
        if (api.variantExpression(choice.row.kind) !== "Prefix") {
            assert.deepEqual(choice.value.installs, { yes: null, no: null });
        }
    }
    assert.equal(rows("Coalesce")[0].value.acquire, null);
    const logical = rows("ShortCircuit");
    assert.equal(logical.length, 4);
    for (const row of logical) {
        const left = body.expression(row.value.left);
        assert.notDeepEqual(left.row.type, empty);
        if (row.row.site.start < body.source.indexOf("return")) {
            assert.deepEqual(row.row.type, empty);
            assert.deepEqual(row.value.installs, { yes: null, no: null });
        } else {
            assert.ok(row.value.installs.yes && row.value.installs.no);
            assert.deepEqual(row.row.type, left.row.type);
        }
    }
}

export function foldedStatement(api) {
    const source = `
        function f<T extends int32 | uint8>(x: T): void {
            const held: T | null = x;
            held ?? x;
        }
        export function run(x: int32): void { f(x); }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "f", null);
    const root = api.textStatement(body, body.root);
    const statement = api.textStatement(body, root.kind.value.children[1]);
    const observed = api.textExpression(body, statement.kind.value.value.expression);
    assert.equal(api.variantExpression(observed.kind), "Read");
    assert.equal(api.textBinding(body, observed.kind.value.root.value.position).name, "held");
}
