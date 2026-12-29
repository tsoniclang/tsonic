import { examples } from "../../../support/run-text.mjs";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { compile, exercise } from "../../../support/project.mjs";

const cases = await examples("records/fields-in-programs");
const people = `
    class Dog { name: string; age: int32; constructor(age: int32, name: string) { this.name = name; this.age = age; } }
    type Cat = { name: string, age: int32 };
    type Stone = { weight: int32 };
`;

test("code outside gives and gets a record as an object with its fields", () => {
    exercise(
        compile({ "main.ts": cases["records-outside-give-get"].source }, { names: ["older", "all", "grow"] }),
        `
        const cat = { age: 3, name: "a" };
        assert.deepEqual(api.older({ name: "x", age: 5 }, 2), { name: "x", age: 7 });
        assert.deepEqual(api.all([cat]), { count: 1, first: { name: "a", age: 3 } });
        assert.deepEqual(api.all([]), { count: 0, first: null });
    `,
    );
});

test("a function is refused if code outside cannot tell the members of a union apart", () => {
    const refused = (text, members) =>
        compile(
            { "main.ts": people + "\n" + text },
            {
                names: ["go"],
                reject: new RegExp(
                    "main\\.ts:\\d+:\\d+ JS_EXPORT Code outside cannot tell the members of " + members + " apart",
                ),
            },
        );
    refused("export function go(value: Cat | Dog): int32 { return value.age; }", ".*Dog.*");
    refused(
        "export function go(n: int32): { x: int32 } | { x: float64 } { if (n === 0) return { x: 1.5 }; return { x: n }; }",
        ".*x: float64.*",
    );
    refused("export function go(n: int32): (int32 | float64)[] { return [n, 1.5]; }", "int32 \\| float64");
    refused(
        "export function go(n: int32): { part: { all: Cat | Stone } } { return { part: { all: { weight: n } } }; }",
        ".*weight.*",
    );
    refused(
        'export function go(call: (value: Cat | Dog) => int32): int32 { return call(new Dog(1, "a")); }',
        ".*Dog.*",
    );
});

test("members that look the same are possible inside of the program and of a class", () => {
    exercise(
        compile({ "main.ts": cases["lookalike-members-inside"].source }, { names: ["open", "look", "choose"] }),
        `
        const kennels = [0, 1, 2].map(kind => api.open(kind));
        assert.deepEqual(kennels.map(kennel => api.look(kennel)), ["d 1", "c 20", "300"]);
        assert.deepEqual(kennels.map(kennel => api.choose(kennel)), [1, 2, 3]);
    `,
    );
});

test("the names of objects of JavaScript are ordinary fields", () => {
    exercise(
        compile({ "main.ts": cases["ordinary-js-object-names"].source }, { names: ["go", "read"] }),
        `
        const odd = api.go(4);
        assert.deepEqual(Object.entries(odd).sort(), [["__proto__", 8], ["constructor", 2], ["then", 4], ["toString", 3]]);
        assert.equal(Object.getPrototypeOf(odd), Object.prototype);
        assert.equal(api.read(odd), 8234);
    `,
    );
});

test("a part goes directly to its name, and a part without a name is not read", () => {
    const program = compile(
        { "main.ts": cases["destructuring-parts"].source },
        { names: ["sum", "values", "changed"] },
    );
    const text = readdirSync(join(program.cwd, "out"))
        .filter(name => /^module\d+\.mjs$/.test(name))
        .map(name => readFileSync(join(program.cwd, "out", name), "utf8"))
        .join("\n");
    assert.match(text, /const x = \$\d+\.x;/);
    assert.match(text, /for \(const \S+ of \S+\.values\(\)\)/);
    assert.match(text, /const value = \S+\.value;/);
    assert.doesNotMatch(text, /\.label|\.key\b|\.value\.value/);
    exercise(
        program,
        `
        assert.equal(api.sum([{ x: 2, y: 3, label: "a" }, { x: 4, y: 5, label: "b" }]), 26);
        assert.equal(api.values([1, 2, 3]), 9);
        assert.equal(api.changed({ x: 1, y: 2, label: "" }), 6);
    `,
    );
});

test("record keys keep layout order and a list traversal uses the bound element", () => {
    const program = compile(
        {
            "main.ts": `
        type Row = { key: int32, amount: int32 };
        export function sum(count: int32): int32 {
            let rows: Row[] = [];
            for (let i: int32 = 0; i < count; i += 1) rows.add({ key: i & 31, amount: i & 127 });
            rows.add({ amount: 0, key: 2 });
            let total: int32 = 0;
            for (const row of rows) {
                if (row.key === 2) continue;
                if (row.key === 5) break;
                total += row.amount;
            }
            return total;
        }
    `,
        },
        { names: ["sum"] },
    );
    const text = readFileSync(join(program.cwd, "out", program.manifest.exports[0].module), "utf8");
    assert.equal(text.match(/\{ amount: [^,]+, key: [^}]+ \}/g)?.length, 2);
    assert.doesNotMatch(text, /(?:key|amount): void 0/);
    // Advance binds the already checked element. A second lookup or
    // copying its fields into a fresh record costs another read.
    assert.match(text, /const row = [\w$]+\[[\w$]+\];|for \(const row of /);
    assert.match(text, /row\.key === 2/);
    assert.match(text, /row\.key === 5/);
    assert.match(text, /total \+ row\.amount/);
    exercise(
        program,
        `
        assert.equal(api.sum(0), 0);
        assert.equal(api.sum(3), 1);
        assert.equal(api.sum(7), 8);
    `,
    );
});
