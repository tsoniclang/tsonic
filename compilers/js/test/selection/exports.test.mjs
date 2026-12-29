import assert from "node:assert/strict";
import test from "node:test";
import * as api from "../../dist/index.js";
import { accepted, collect, position, prepared } from "../../build/project.mjs";
import { compile, exercise, inert } from "../support/project.mjs";

const run = "export function run(): int32 { return 1; }";

test("R458: a library exports functions of its root", () => {
    const refuse = (files, name) =>
        compile(files, {
            names: ["run", name],
            reject: new RegExp("JS_EXPORT Missing concrete function export " + name + " in main[.]ts"),
        });
    refuse({ "main.ts": run }, "absent");
    refuse({ "main.ts": run + "function local(): int32 { return 2; }" }, "local");
    refuse({ "main.ts": run + "export class Box { size(): int32 { return 2; } }" }, "size");
    refuse({ "main.ts": run + "export function same<T>(value: owned<T>): T { return move(value); }" }, "same");
    refuse({ "main.ts": run, "other.ts": "export function other(): int32 { return 2; }" }, "other");
});

test("R458: an application starts at its main and exports nothing else", () => {
    const { manifest } = compile({ "main.ts": run + "export function main(): void { run(); }" });
    assert.deepEqual(
        manifest.exports.map(entry => entry.name),
        ["main"],
    );
});

test("R459: an exported name selects one function, once", () => {
    const sizes =
        "export function size(value: int32): int32 { return value; } export function size(value: boolean): int32 { return 2; }";
    compile(
        { "main.ts": sizes },
        { names: ["size"], reject: /JS_EXPORT Ambiguous concrete function export size in main\.ts/ },
    );
    compile(
        { "main.ts": run },
        { names: ["run", "run"], reject: /tsonic\.json JS_EXPORT Repeated concrete function export run in main\.ts/ },
    );
});

test("R459: a function can have several exported names", () => {
    const output = compile({ "main.ts": run + "export { run as again };" }, { names: ["run", "again"] });
    exercise(output, "assert.equal(api.run() + api.again(), 2);");
});

test("a position that is not an unsigned number of 32 bits is refused in the call that gets it", () => {
    const options = api.createOptions(false);
    api.linkFunction(options, "id", "function", api.libraryExport("library", "named", "run"));
    const choices = api.createChoices();
    const invalid = error =>
        error instanceof Error &&
        error.name === "Error" &&
        error.message === "Invalid position" &&
        error.cause instanceof RangeError &&
        error.cause.message === error.message;
    for (const wrong of [-1, 1.5, NaN, 2 ** 32, "0", null, undefined]) {
        assert.throws(() => api.selectName(choices, wrong, "run"), invalid);
        assert.throws(() => api.selectEntry(choices, wrong), invalid);
        assert.throws(() => api.linkValue(options, "union", wrong), invalid);
    }
});

test("a link with an unknown word is refused in the call that gets it", () => {
    const options = api.createOptions(false);
    assert.throws(
        () => api.linkFunction(options, "id", "method", api.libraryExport("library", "named", "run")),
        /Unknown form of a link: method/,
    );
    assert.throws(
        () => api.linkFunction(options, "id", "function", api.libraryExport("library", "star", "run")),
        /Unknown access of a link: star/,
    );
    assert.throws(() => api.linkValue(options, "map", 1), /Unknown conversion: map/);
});

test("a static member needs a function link and a field needs a class", () => {
    const options = api.createOptions(false);
    assert.throws(() => api.linkValue(options, "same", 0), /conversion without a function or field/);
    assert.throws(() => api.linkStatic(options, "make"), /static function without a link/);
    assert.throws(() => api.linkField(options, "size", false), /field without a class/);
});

test("each class of plain data has one link and each visible field has one conversion", async () => {
    const main = { instance: "app", module: "main.ts", bytes: Buffer.from(run), named: null };
    const program = accepted(api, await collect(api, false, [main], {}));
    const choices = api.createChoices();
    api.selectName(choices, position(api, program, "app", "main.ts"), "run");
    const request = prepared(api, program, choices);
    const linked = () => {
        const options = api.createOptions(false);
        api.linkObject(options, "Point");
        return options;
    };
    const twice = linked();
    api.linkObject(twice, "Point");
    assert.throws(() => api.emitJavaScript(request, twice), /class of plain data that is linked twice/);
    const missing = linked();
    api.linkField(missing, "size", false);
    assert.throws(() => api.emitJavaScript(request, missing), /conversion.*field size/i);
    const complete = linked();
    api.linkField(complete, "size", false);
    api.linkValue(complete, "same", 0);
    api.linkText(complete, "kind", "point");
    assert.ok(api.emitJavaScript(request, complete).project);
});

// Both dependencies define a Cell and a read. The binding, the initializer and the
// mutable receiver must all belong to the selected module.
function counter(factor) {
    return `
        class Cell {
            value: int32;
            constructor(n: int32) { this.value = n; }
            advance(this: mut<Cell>): void { this.value += ${factor}; }
        }
        export function read(n: int32): int32 {
            let cell = new Cell(n * ${factor});
            cell.advance();
            return cell.value;
        }
    `;
}

const label = 'a "quoted" line\nλ🌍\\end';
const root = `
    import { read as low } from "./low.js";
    import { read as high } from "./high.js";
    export function pair(n: int32): int32 { return high(n) * 100 + low(n); }
    export function text(): string { return ${JSON.stringify(label)}; }
    export { pair as other };
`;

for (const reverse of [false, true]) {
    for (const names of [["pair"], ["text", "other"], ["other", "pair", "text"]]) {
        test("publication with " + names.join(", ") + " and reverse=" + reverse, () => {
            const files = [
                ["low.ts", counter(2)],
                ["high.ts", counter(7)],
            ];
            const output = compile(
                {
                    "main.ts": root,
                    ...Object.fromEntries(reverse ? files.reverse() : files),
                },
                { names },
            );
            assert.deepEqual(output.manifest.exports.map(e => e.name).sort(), [...names].sort());
            inert(output);
            exercise(
                output,
                `
                for (const name of ${JSON.stringify(names)}) {
                    if (name === "text") assert.equal(api.text(), ${JSON.stringify(label)});
                    else {
                        for (let n = -8; n <= 8; n++) assert.equal(api[name](n), 702 * (n + 1));
                    }
                }
            `,
            );
        });
    }
}

test("a caller outside gives a base and a key for a loan with an address, and an array for such a result", () => {
    const output = compile(
        {
            "main.ts": `
        class Point { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
        export function put(p: mut<Point>): void { p = new Point(5, 6); }
        export function shift(p: mut<Point>): void { p.x += 1; }
        export function set(n: mut<int32>): void { n = 9; }
        export function part(p: mut<Point>): mut<int32> { return p.y; }
        export function whole(p: mut<Point>, x: int32): mut<Point> { p.x = x; return p; }
        export function look(p: mut<Point>): mut<int32> { return p.x; }
        export function make(): Point { return new Point(1, 2); }
        export function use(p: mut<Point>): void { set(part(p)); put(whole(p, 1)); }`,
        },
        { names: ["put", "shift", "set", "part", "whole", "look", "make", "use"] },
    );
    const forms = Object.fromEntries(
        output.manifest.exports.map(row => [row.name, [...row.parameters, row.result].join(" ")]),
    );
    assert.deepEqual(forms, {
        put: "Location Direct",
        shift: "Location Direct",
        set: "Location Direct",
        part: "Location Location",
        whole: "Location Direct Location",
        look: "Location Location",
        make: "Direct",
        use: "Location Direct",
    });
    // Another key than any that the program itself passes.
    exercise(
        output,
        `
        const cell = [api.make()], row = { mine: api.make() }, keys = [];
        api.put(cell, 0); api.put(row, "mine");
        assert.deepEqual([cell[0].x, row.mine.y], [5, 6]);
        api.shift(row, "mine");
        assert.equal(row.mine.x, 6);
        let base = api.part(row, "mine", keys);
        base[keys[0]] = 20;
        assert.equal(row.mine.y, 20);
        api.set(base, keys[0]);
        assert.equal(row.mine.y, 9);
        base = api.whole(row, "mine", 7, keys);
        assert.equal(base[keys[0]].x, 7);
        base[keys[0]] = api.make();
        assert.equal(row.mine.x, 1);
        base = api.look(row, "mine", keys);
        assert.equal(base, row.mine);
        assert.equal(base[keys[0]], 1);
        base[keys[0]] = 42;
        assert.equal(row.mine.x, 42);
        api.use(row, "mine");
        assert.deepEqual([row.mine.x, row.mine.y], [5, 6]);
    `,
    );
});

test("an alias selected by name and id is refused on the second request in either order", async () => {
    const bytes = Buffer.from("function f(): int32 { return 7; } export { f as g };");
    const program = accepted(
        api,
        await collect(api, false, [{ instance: "app", module: "main.ts", bytes, named: null }], {}),
    );
    const entries = api.programEntries(program.program),
        id = entries.findIndex(row => row.name === "g");
    assert.notEqual(id, -1);
    for (const byName of [true, false]) {
        const choices = api.createChoices();
        for (const name of [byName, !byName]) {
            if (name) {
                api.selectName(choices, entries[id].root, "g");
            } else {
                api.selectEntry(choices, id);
            }
        }
        const { request, issue } = api.prepareJavaScript(program, choices);
        assert.equal(request, null);
        assert.deepEqual([issue.position, issue.reason], [1, "Repeated"]);
        assert.equal(issue.site, null);
        assert.equal(issue.related, null);
    }
});
