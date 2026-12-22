import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const declarations = `
    import { Shared, Weak, Atomic, Mutex, Task, Sequence, Error } from "tsonic/resources";
    import { FixedArray, Fin } from "tsonic/collections";
    class P {}
    @reference class R {}
    interface Shape { area(): int32; }
    class View {
        value: borrow<int8, x>;
        constructor(x: int8) { this.value = x; }
    }
    class Box<T> {
        item: T;
        constructor(item: owned<T>) { this.item = move(item); }
    }
    function app<T>(f: (v: owned<T>) => T, x: owned<T>): origins<T, x> {
        return f(move(x));
    }
`;

// Cover the writable value families. There is deliberately no construction
// of a resource here. Its type arguments can describe a view even when the
// normal storage rules exclude installing that view in a resource.
const types = [
    "int8", "int16", "int32", "int64", "uint8", "uint16", "uint32", "uint64",
    "float32", "float64", "boolean", "string", "null", "undefined",
    "P", "R", "Shape", "View", "View|null", "Box<View>", "()=>int32",
    "FixedArray<int32,2>", "Fin<4>", "Shared<P>", "Weak<P>", "Atomic<int32>",
    "Mutex<int32>", "Task<int32>", "Sequence<int32>", "Error",
    "Shared<P>|null", "FixedArray<Shared<P>,2>", "Box<Shared<P>>",
    "Mutex<View>", "Shared<View>", "Weak<View>", "Task<View>", "Sequence<View>",
];

for (const type of types) {
    test("written and substituted callback origins agree for " + type, () => {
        const source = declarations + `
            type Item = ${type};
            function id(x: owned<Item>): Item { return move(x); }
            function named(x: owned<Item>): void { app<Item>(id, move(x)); }
            function arrow(x: owned<Item>): void { app<Item>((v) => move(v), move(x)); }
        ` + good;
        const result = check(source);
        if (result.kind() === Rejected) {
            const d = result.diagnostics().at(0);
            assert.fail(type + " " + d.code() + " at " + d.line() + "," + d.column());
        }
        assert.equal(result.kind(), Accepted);
    });
}
