import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { inventory, exceptionsMatch, outstanding } from "./safety.mjs";
import { projectsOf } from "../support/emission.mjs";

test("count every name in code, excluding string contents and comments", () => {
    const text = [
        '""" unsafe_alloc',
        'unsafe_value """',
        'var s = "escaped \\" unsafe_take" # unsafe_get',
        "x.unsafe_get(1).unsafe_value()",
        "var a: Pointer[Int, MutUnsafeAnyOrigin]",
        "var b: Pointer[Int, MutUntrackedOrigin]",
    ].join("\n");
    const rows = inventory("example.mojo", text);
    assert.deepEqual(
        rows.map(r => [r.line, r.column, r.word, r.row]),
        [
            [4, 3, "unsafe_get", 11],
            [4, 17, "unsafe_value", 12],
            [5, 21, "MutUnsafeAnyOrigin", 7],
            [6, 21, "MutUntrackedOrigin", 7],
        ],
    );
    assert.ok(rows.every(r => r.status === "blocked"));
});

test("a row, a matching path or an unknown spelling cannot grant permission", () => {
    const path = "numbers/remainder.mojo";
    const call = 'return external_call["fmod", Float64](left, right)';
    assert.equal(inventory(path, call, true)[0].status, "blocked");
    for (const row of [
        inventory(path, call),
        inventory("elsewhere.mojo", call, true),
        inventory(path, call.replace("Float64", "Float32"), true),
        inventory(path, "unsafe_other()", true),
        inventory("async/inbox.mojo", "from std.ffi import external_call", true),
    ]) {
        assert.equal(row[0].status, "blocked");
    }
    assert.equal(inventory(path, "bitcast[DType.uint64](v)")[0].status, "checked");
});

test("only the process constant maker accounts for its retained allocation and both operations stay pending", () => {
    const make = "def _makeconstant():\n    return owner^.unsafe_take_allocation().unsafe_leak()";
    const rows = (path, text) => inventory(path, text, true).map(site => [site.row, site.status]);
    assert.deepEqual(rows("storage/place.mojo", make), [
        [15, "blocked"],
        [15, "blocked"],
    ]);
    const unknown = [
        [null, "blocked"],
        [null, "blocked"],
    ];
    assert.deepEqual(rows("storage/place.mojo", make.replace("_makeconstant", "other")), unknown);
    assert.deepEqual(rows("other.mojo", make), unknown);
});

test("only the two slot relocations classify a consuming write in row 15", () => {
    const source = ["transferslots", "slideslots", "other"]
        .map(name => "def " + name + "[T: Movable]():\n    target.unsafe_write_move_from(source)")
        .join("\n");
    const rows = path => inventory(path, source, true).map(entry => [entry.row, entry.status]);
    assert.deepEqual(rows("storage/slots.mojo"), [
        [15, "blocked"],
        [15, "blocked"],
        [null, "blocked"],
    ]);
    assert.deepEqual(rows("other.mojo"), Array(3).fill([null, "blocked"]));
});

test("only the shipped row 22 helper returns the acknowledged element", () => {
    const path = "collections/slice.mojo";
    const source =
        "def acknowledgedindex[T: AnyType, o: Origin](view: Span[T, o], at: Int) -> ref[o] T:\n    return view.unsafe_get(at)";
    assert.deepEqual(
        inventory(path, source, true).map(x => [x.row, x.status]),
        [[22, "boundary"]],
    );
    for (const places of [
        inventory(path, source),
        inventory("elsewhere.mojo", source, true),
        inventory(path, source.replace("(at)", "(at+1)"), true),
        inventory(path, source + "\n" + source, true),
    ]) {
        assert.ok(places.length > 0 && places.every(x => x.status === "blocked"));
    }
});

test("only the signed Mojo rows can admit an unchecked operation", async () => {
    const path = process.env.TSONIC_MOJO_EXCEPTIONS;
    if (process.env.TSONIC_MOJO_RELEASE) {
        assert.ok(path, "supply the signed exception table");
    }
    if (path) {
        assert.ok(exceptionsMatch(await readFile(path, "utf8")));
    }
    assert.ok(!exceptionsMatch("| Mojo | row 99: anything |"));
});

test("identify new and retired unchecked places in generated output, runtime, helpers and packages", async () => {
    const source = `export function sum(xs: int32[], y: int32 | null): int32 {
        let n: int32 = y ?? 0;
        for (const x of xs) n += x;
        return n;
    }`;
    const { projects } = projectsOf({ source, library: true });
    const packages = process.env.TSONIC_MOJO_PACKAGES;
    const pending = (await readFile(new URL("pending.tsv", import.meta.url), "utf8"))
        .split("\n")
        .filter(line => line && (packages || !line.startsWith("package\t")));
    const actual = await outstanding(
        projects.flatMap(p => p.files),
        packages,
    );
    const known = new Set(pending),
        found = new Set(actual);
    assert.deepEqual(
        actual.filter(row => !known.has(row)),
        [],
        "unapproved or changed site",
    );
    assert.deepEqual(
        pending.filter(row => !found.has(row)),
        [],
        "remove retired sites",
    );
    if (process.env.TSONIC_MOJO_RELEASE) {
        assert.ok(packages, "supply native package sources");
        assert.equal(pending.length, 0, "no pending operations may ship");
    }
});

test("read rounds keep the owner, the item and both exit paths", () => {
    const source = `export function sum(xs: int32[], ys: int32[], y: int32 | null): int32 {
        let n: int32 = y ?? 0;
        for (const x of xs) {
            if (x < 0) break;
            for (const z of ys) {
                if (z === 0) continue;
                n += z * x;
            }
        }
        for (const q of ys) { let a = q; a += 1; n += a; }
        return n;
    }`;
    const { projects } = projectsOf({ source, library: true });
    const code = projects[0].files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.match(code, /\by\.value\(\)/);
    assert.match(code, /for x in xs:[\s\S]*break[\s\S]*for z in ys:[\s\S]*continue[\s\S]*z \* x/);
    assert.match(code, /for q in ys:[\s\S]*var a: Int32 = q[\s\S]*a \+= Int32\(1\)/);
    assert.doesNotMatch(code, /unsafe_|UnsafeAnyOrigin|lend\(|len\(|while /);
});

test("Lowering §4 keeps a direct call and a returned function distinct", () => {
    const emit = source => projectsOf({ source, library: true }).projects[0].files;
    const direct = emit(`export function twice(n: int32): int32 {
        const f = (x: int32): int32 => x + x;
        return f(n);
    }`);
    const code = direct.map(f => f.text).join("\n");
    assert.match(code, /twice_closure\(n\)/);
    assert.doesNotMatch(code, /noobject|forget\(|\.call\(|Callable(?:_|\b)|UnsafeAnyOrigin/);
    assert.ok(!direct.some(f => f.path === "tsonic_types.mojo"));
    const returned = emit(`export function make(): (n: int32) => int32 {
        const f = (x: int32): int32 => x + x;
        return move(f);
    }`);
    const types = returned.find(f => f.path === "tsonic_types.mojo");
    assert.match(types.text, /def call\(self,/);
    assert.match(types.text, /return make_closure\(/);
    assert.doesNotMatch(returned.map(f => f.text).join("\n"), /noobject|var object:|UnsafeAnyOrigin/);
});
