import assert from "node:assert/strict";
import { checked } from "../readings.mjs";

export function supplierDefinitions(api) {
    function applications(source, name) {
        const assembly = checked(api, { library: true, source });
        const selected = api.textSelection(assembly, "run");
        const groups = api.writtenDefinitions(assembly, selected);
        const bodies = api
            .readings(assembly, selected)
            .map(({ number, device }) => api.readingBody(selected, number, device))
            .filter(body => body.definition.name === name);
        assert.equal(bodies.length, 2, name);
        return bodies.map(body => {
            const calls = body.rows.expressions.filter(row => api.variantExpression(row.kind) === "Call");
            assert.equal(calls.length, 1);
            return {
                group: groups[body.number + 1],
                suppliers: calls[0].kind.value.target.suppliers,
                joined: api.writtenCallbacks(assembly, selected, body.number),
            };
        });
    }

    const pair = applications(
        `
        type Read = () => int32;
        function observe<T>(value: T): int32 { return 1; }
        class Caller {
            relay<T>(value: T): int32 { return observe<T>(value); }
        }
        export function run(cb: Read): int32 {
            const caller = new Caller();
            return caller.relay<Read>(cb) + caller.relay<int32>(4);
        }
        `,
        "relay",
    );
    assert.ok(pair.some(row => row.suppliers[0] === null));
    assert.ok(pair.some(row => row.suppliers[0]?.length === 0));
    assert.equal(pair[0].group, pair[1].group);

    const [left, right] = applications(
        `
        type Read = () => int32;
        function left(): int32 { return 1; }
        function right(): int32 { return 2; }
        function lend(cb: Read): borrow<Read, cb> { return cb; }
        function forward<T>(cb: Read, value: T): borrow<Read, cb> { return lend(cb); }
        export function run(): int32 {
            const x: Read = left;
            const y: Read = right;
            return forward<int32>(x, 1)() + forward<boolean>(y, false)();
        }
    `,
        "forward",
    );
    assert.equal(left.suppliers[0].length, 1);
    assert.equal(right.suppliers[0].length, 1);
    assert.notEqual(left.suppliers[0][0].invocation, right.suppliers[0][0].invocation);
    assert.equal(left.group, right.group);
    assert.deepEqual(left.joined, [2]);
    assert.deepEqual(right.joined, [2]);

    const [first, second] = applications(
        `
        import { Block, end, allocate, put } from "lang:storage";
        import { unsafe } from "lang:unsafe";
        type Read = () => int32;
        class First { readonly cb: origins<Read, cb>; constructor(cb: owned<Read>){this.cb=move(cb);} }
        class Second { readonly cb: origins<Read, cb>; constructor(cb: owned<Read>){this.cb=move(cb);} }
        function finish<T>(rows: mut<Block<T>>):void { unsafe(() => end(rows, 0)); }
        export function run(first: owned<Read>, second: owned<Read>): void {
            let a = allocate<First>(1);
            let b = allocate<Second>(1);
            unsafe(() => put(a, 0, new First(move(first))));
            unsafe(() => put(b, 0, new Second(move(second))));
            finish<First>(a);
            finish<Second>(b);
        }
    `,
        "finish",
    );
    assert.deepEqual(first.suppliers, [null, []]);
    assert.deepEqual(second.suppliers, [null, []]);
    assert.equal(first.group, second.group);
}
