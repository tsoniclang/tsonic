import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compile, exercise, text } from "../support/project.mjs";

function fixture(root, names, worker) {
    const source = readFileSync(new URL("./" + root, import.meta.url), "utf8");
    const output = compile({ [root]: source }, { root, names, worker, dependencies: { "@tsonic/common": "*" } });
    // The output does not look at types while it runs.
    for (const file of [...output.modules, ...output.runtime.map(name => "runtime/" + name)]) {
        assert.doesNotMatch(text(output, file), /\b(?:Proxy|Reflect|checkSource|TypeRef|originParameter)\b/);
    }
    exercise(
        output,
        `
        import * as control from ${JSON.stringify(new URL("./control.mjs", import.meta.url).href)};
        for (const name of ${JSON.stringify(names)}) {
            const shared = name === "retain" || name === "upgrade";
            const key = ${worker} && shared ? "worker" + name[0].toUpperCase() + name.slice(1) : name;
            const args = name === "indexed" ? [[1,2,3,4,5,6,7,8]] : name === "dispatch" ? [true,false] : [2];
            const size = shared || ${worker} ? 32768 : 262144;
            for (const n of [0, 1, 9, 111, size]) for (const arg of args) {
                assert.equal(api[name](n, arg), control[key](n, arg), name + " " + n);
            }
        }
    `,
    );
    return output;
}

test("cost controls cover ordinary and guarded operations", () => {
    const output = fixture(
        "loops.ts",
        ["scalar", "guarded", "indexed", "location", "specialized", "dispatch", "closure", "cleanup"],
        false,
    );
    // The programs contain the checks.
    const modules = output.modules.map(file => text(output, file)).join("\n");
    assert.match(modules, /\bbounds\(/);
    assert.match(modules, /The result does not fit the type/);
    exercise(
        output,
        `
        const row = [1,2,3,4,5,6,7,8];
        assert.equal(api.scalar(9), 36);
        assert.equal(api.guarded(9), 28);
        assert.equal(api.indexed(9, row), 37);
        assert.equal(api.location(9), 36);
        assert.equal(api.specialized(9), 45);
        assert.equal(api.dispatch(9, true), 45);
        assert.equal(api.dispatch(9, false), 54);
        assert.equal(api.closure(9, 2), 54);
        assert.equal(api.cleanup(9), 9);
    `,
    );
});

for (const worker of [false, true]) {
    test("cost controls cover retain and weak upgrade with worker=" + worker, () => {
        const output = fixture("shared.ts", ["retain", "upgrade"], worker);
        exercise(
            output,
            `
            assert.equal(api.retain(100), 100);
            assert.equal(api.upgrade(100), 100);
        `,
        );
    });
}

test("the loops over maps do what the controls do", () => {
    const output = fixture("maps.ts", ["counted", "walked", "thinned", "collected"], false);
    exercise(
        output,
        `
        import * as control from ${JSON.stringify(new URL("./control.mjs", import.meta.url).href)};
        for (const name of ["counted", "walked", "thinned", "collected"]) for (const n of [0, 1, 64, 111, 5000]) assert.equal(api[name](n), control[name](n), name + n);
    `,
    );
});

test("cost controls use real atomic storage and the worker mutex", () => {
    const output = fixture("worker.ts", ["atomic", "locked"], true);
    exercise(
        output,
        `
        assert.equal(api.atomic(100), 100);
        assert.equal(api.locked(100), 100);
    `,
    );
});

test("literal names stay ordinary data, including a field named __proto__", () => {
    const output = compile(
        {
            "main.ts": `
        import { Copy } from "lang:capabilities";
        class Row implements Copy {
            __proto__: int32;
            code: int32;
            constructor(n:int32) { this.__proto__ = n; this.code = n; }
        }
        const item = new Row(42);
        export function fresh():Row { return item; }
        export function twice(row:Row):Row { return row; }
    `,
        },
        { names: ["fresh", "twice"] },
    );
    // A computed name costs time in an object literal. Only this one needs it.
    assert.match(text(output, output.modules[0]), /\["__proto__"\]:/);
    assert.doesNotMatch(text(output, output.modules[0]), /\["code"\]:/);
    exercise(
        output,
        `
        const row = api.fresh();
        const other = api.twice(row);
        row.code = 0;
        for (const value of [row, other, api.fresh()]) {
            assert.equal(Object.getPrototypeOf(value), Object.prototype);
            assert.ok(Object.hasOwn(value, "__proto__"));
            assert.equal(value.__proto__, 42);
        }
        assert.equal(other.code, 42);
        assert.equal(api.fresh().code, 42);
    `,
    );
});

const escaping = field => `
        import { Copy } from "lang:capabilities";
        class Tag implements Copy {
            ${field}: uint32;
            constructor(code: uint32) { this.code = code; }
            matches(other: Tag): boolean { return this.code === other.code; }
            forward(other: Tag): Tag { return other; }
        }
        const value = new Tag(42);
        export function compare(x: Tag, y: Tag): boolean { return x.matches(value) && y.matches(value); }
        export function fresh(): Tag { return value; }
        export function through(x: Tag): Tag { return x.forward(value); }
    `;

// The object is written once, and a comparison reads it without a copy.
function escaped(field) {
    const output = compile({ "main.ts": escaping(field) }, { names: ["compare", "fresh", "through"] });
    const written = text(output, output.modules[0]);
    assert.equal(written.match(/\bcode: 42\b/g)?.length, 1);
    assert.doesNotMatch(written.match(/^function compare\([^]*?^}/m)[0], /copy|code:/);
    return output;
}

test("a private constant that outside code may not change is the same object everywhere", () => {
    exercise(
        escaped("readonly code"),
        `
        const x = api.fresh();
        assert.equal(api.through(x), x);
        assert.equal(api.fresh(), x);
        assert.equal(api.compare(x, { code: 42 }), true);
        assert.equal(api.compare(x, { code: 7 }), false);
    `,
    );
});

test("private constants stay inside field comparisons even when other uses escape", () => {
    const output = escaped("code");
    exercise(
        output,
        `
        const x = api.fresh();
        const y = api.through(x);
        assert.notEqual(x, y);
        assert.equal(api.compare(x, y), true);
        x.code = y.code = 0;
        assert.equal(api.compare(x, y), false);
        assert.equal(api.compare(api.fresh(), api.through(x)), true);
        assert.equal(api.fresh().code, 42);
        assert.equal(api.through(x).code, 42);
    `,
    );
});

test("a reading formal still gets the old value of a local changed by another argument", () => {
    const output = compile(
        {
            "main.ts": `
        import { Copy } from "lang:capabilities";
        class Tag implements Copy {
            code: int32;
            constructor(code: int32) { this.code = code; }
        }
        function read(first: Tag, later: int32): int32 { return 10 * first.code + later; }
        function change(t: mut<Tag>): int32 { t.code = 7; return t.code; }
        export function run(): int32 { let t = new Tag(3); return read(t, change(t)); }
        `,
        },
        { names: ["run"] },
    );
    exercise(output, "assert.equal(api.run(), 37);");
});
