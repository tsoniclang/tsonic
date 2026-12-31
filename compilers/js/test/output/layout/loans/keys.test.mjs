import assert from "node:assert/strict";
import { test } from "node:test";
import { exercise, installed } from "../../../support/project.mjs";
import { run } from "../../../support/source.mjs";
import { quiet } from "../../../support/foreign.mjs";

const pixel = `type Pixel = { red:int32, blue:int32 };`;
const setter = `function set(it:mut<int32>, value:int32):void { it = value; }`;

test("a loan is passed as the object, as a base with a known key, or as both", async () => {
    const { api } = await run(
        pixel +
            setter +
            `
        function put(it:mut<Pixel>, next:owned<Pixel>):void { it=move(next); }
        export function change(it:owned<Pixel>, list:mut<int32[3]>, at:int32, value:int32):Pixel {
            put(it, {red:value,blue:value});
            set(it.blue, at);
            set(list[uint32(at)], value);
            return move(it);
        }`,
    );
    const numbers = [0, 0, 0];
    assert.deepEqual(api.change({ red: 1, blue: 1 }, [numbers], 0, 2, 8), { red: 8, blue: 2 });
    assert.deepEqual([...numbers], [0, 0, 8]);
});

test("a returned loan brings its key back, also through functions, function values and interfaces", async () => {
    const ways = {
        direct: "pass(it.row, 1)",
        value: "f(it.row, 1)",
        member: "look.at(it.row, 1)",
    };
    const header = `
        type Row = int32[3];
        type Box = { row: Row };
        type Find = (row:mut<Row>, at:int32)=>mut<int32,row>;
        function find(row:mut<Row>, at:int32):mut<int32,row> { return row[uint32(at)]; }
        function pass(row:mut<Row>, at:int32):mut<int32,row> { return find(row, at); }
        interface Seen { at(row:mut<Row>, i:int32):mut<int32,row>; }
        class Reader implements Seen { at(row:mut<Row>, i:int32):mut<int32,row> { return row[uint32(i)]; } }`;
    const source = Object.entries(ways)
        .map(
            ([name, call]) => `
        export function ${name}(it:mut<Box>, n:int32, other:mut<Box>):void {
            ${name === "member" ? "const look:Seen=new Reader();" : name === "value" ? "const f:Find = pass;" : ""}
            set(${call}, n);
            let kept:mut<int32> = ${call};
            set(other.row[uint32(n)],4);
            kept += 1;
            ${call};
        }`,
        )
        .join("");
    const { text, api } = await run(setter + header + source);
    assert.doesNotMatch(text, /^ {4}.*\)\[keys\[0\]\];$/m, "nothing reads through a loan that is not used");
    for (const name of Object.keys(ways)) {
        const one = { row: [0, 0, 0] },
            other = { row: [0, 0, 0] };
        api[name]([one], 0, 2, [other], 0);
        assert.deepEqual(
            [[...one.row], [...other.row]],
            [
                [0, 3, 0],
                [0, 0, 4],
            ],
            name,
        );
    }
});

test("a function of the platform gets a base and a key, and returns them the same way", async () => {
    const { api } = await run(
        pixel +
            `
        declare function change(x:mut<int32>, value:int32):void;
        declare function choose(p:mut<Pixel>):mut<int32,p>;
        export function run(it:owned<Pixel>):Pixel {
            change(it.blue,3);
            change(choose(it),4);
            choose(it);
            return move(it);
        }`,
        {
            rules: {
                change: { ...quiet, inputs: [{ escapes: "no", writes: ["replace", "none"] }, {}] },
                choose: { ...quiet, inputs: [{ escapes: "result", writes: ["contents", "none"] }] },
            },
            provided: `export function change(base, key, value) { base[key] = value; }
            export function choose(base, key, out) {
                if (out.length !== 1) throw new Error("Expected one slot for the returned key");
                out[0] = "red";
                return base[key];
            }`,
        },
    );
    assert.deepEqual(api.run({ red: 0, blue: 0 }), { red: 4, blue: 3 });
});

test("a loan in a field keeps its key when the field is copied into a slot", async () => {
    const { text, api } = await run(
        pixel +
            setter +
            `
        class Cursor {
            at:mut<int32>; count:int32;
            constructor(n:mut<int32>, count:int32) { this.at=n; this.count=count; }
        }
        export function run(it:mut<Pixel>, n:int32):void {
            { let first=new Cursor(it.red,n); set(first.at,5); let a:mut<int32>=first.at; a+=10; }
            { let next=new Cursor(it.blue,n); set(next.at,6); let b:mut<int32>=next.at; b+=10; }
        }`,
    );
    const one = { red: 0, blue: 0 };
    api.run([one], 0, 1);
    assert.deepEqual(one, { red: 15, blue: 16 });
    // Constructor fields reserve their keys. Extracting either loan needs no empty local.
    assert.doesNotMatch(text.match(/function run\([^]*?\n}/)[0], /void 0/);
});

test("atomic loads and stores retain the element type through the runtime", () => {
    const types = ["int32", "int64", "uint8", "boolean"];
    const atomics = types
        .map(
            type => `
        export function cell_${type}(a:${type}, b:${type}): {old:${type}, now:${type}} {
            const cell = new Atomic<${type}>(a);
            const old = cell.load();
            cell.store(b);
            return {old:old, now:cell.load()};
        }`,
        )
        .join("");
    const output = installed(
        'import { Atomic } from "common:atomic";\n' + atomics,
        types.map(type => "cell_" + type),
    );
    exercise(
        output,
        `
    assert.deepEqual(
        [
            api.cell_int32(-1, 5),
            api.cell_int64(-1n, 1n << 62n),
            api.cell_uint8(255, 0),
            api.cell_boolean(true, false),
            api.cell_boolean(false, true),
        ],
        [
            { old: -1, now: 5 },
            { old: -1n, now: 1n << 62n },
            { old: 255, now: 0 },
            { old: true, now: false },
            { old: false, now: true },
        ],
    );
    `,
    );
});

test("the emitted error is a native Error with its original message", async () => {
    const { api } = await run("export function failure(message:string): Error { return new Error(message); }");
    assert.ok(api.failure("no") instanceof Error);
    assert.equal(api.failure("no").message, "no");
});

test("a loan that comes from two fields has the key of the one it comes from", async () => {
    const { api } = await run(
        pixel +
            setter +
            `
        class Cursor {
            first:mut<int32,a>; second:mut<int32,b>; third:int32;
            constructor(a:mut<int32>, b:mut<int32>, n:int32) { this.first=a; this.second=b; this.third=n; }
        }
        function select(slot:mut<Cursor>, second:boolean):mut<int32,slot> {
            if (second) return slot.second;
            return slot.first;
        }
        export function run(p:mut<Pixel>, next:int32, count:int32):int32 {
            let slot = new Cursor(p.red,p.blue,count);
            for (let i:int32 = 0; i < 2; i += 1) {
                let both:mut<int32> = select(slot, i === 1);
                set(both, next+i);
            }
            let direct:mut<int32> = slot.first;
            return direct + direct;
        }`,
    );
    const one = { red: 0, blue: 0 };
    assert.equal(api.run([one], 0, 5, 0), 10);
    assert.deepEqual(one, { red: 5, blue: 6 });
});

test("a keyed contents loan preserves the identity of a runtime error", async () => {
    const { api } = await run(
        `declare function mark(error: mut<Error>): boolean;
        export function offered(): boolean {
            let report = new Error("failed");
            if (!mark(report)) return false;
            return !mark(report);
        }`,
        {
            rules: { mark: { ...quiet, inputs: [{ escapes: "no", writes: ["contents", "none"] }] } },
            provided: `const offered = new WeakSet();
                export function mark(base, key) {
                    const report = base[key];
                    if (offered.has(report)) return false;
                    offered.add(report);
                    return true;
                }`,
        },
    );
    assert.equal(api.offered(), true);
});
