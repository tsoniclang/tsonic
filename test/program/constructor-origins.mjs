import assert from "node:assert/strict";
import { test } from "node:test";

const fields = `
    class View {
        x: borrow<int32, source>;
        constructor(source: int32) { this.x = source; }
    }
    type Store<T> = View;
    type Whole<T> = T;
    type Maybe<T> = T | null;
    class Box<F extends typefn<1>> {
        readonly item: origins<F<int32>, value>;
        constructor(value: owned<F<int32>>) { this.item = move(value); }
    }
`;

export function checkConstructorOrigins(check, accepted) {
    test("a field can have no loans for one supplied constructor and a nested loan for another", () => {
        accepted(check({ "entry.ts": fields + `
            function complete(given: Box<Maybe>): Box<Whole> {
                return new Box<Whole>(given.item ?? 35);
            }
            export function run(): int32 {
                let n = 7;
                const ref = new Box<Store>(new View(n));
                const a = new Box<Maybe>(null);
                const b = complete(a);
                return ref.item.x + b.item;
            }
        ` }));
    });

    test("a loan introduced by the supplied constructor follows the field through the projection", () => {
        const text = fields + `
            function pass(given: owned<Box<Store>>): origins<Box<Store>, given> { return move(given); }
            export function run(): int32 {
                let n = 7;
                const ref = pass(new Box<Store>(new View(n)));
                n = 8;
                return ref.item.x;
            }
        `;
        const result = check({ "entry.ts": text });
        assert.equal(result.program, null);
        assert.deepEqual(result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [["LOAN02", "ref.item.x"]]);
    });
}
