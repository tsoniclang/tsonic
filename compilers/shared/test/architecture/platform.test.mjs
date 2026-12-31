import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { digest, pin } from "../../bootstrap/archive.mjs";
import * as api from "@tsonic/host";
import { formats, selfBuildSources, targetInputs, targetSources } from "../../bootstrap/build.mjs";
import { catalog } from "../../bootstrap/catalog.mjs";
import { declarations } from "../../bootstrap/declarations.mjs";
import { host } from "./inventory.ts";

// Both forms come from one list. They differ in where the names of the language come from, and in nothing else.
test("the declarations for the released compiler and for the new one say the same", async () => {
    const platform = await catalog();
    const seed = declarations(platform),
        next = declarations(platform, false);
    assert.equal(digest(JSON.stringify(seed)), pin.frontendContracts);
    assert.deepEqual(
        next.map(module => module.source),
        host,
    );
    assert.deepEqual(
        next.map(module => module.source),
        seed.map(module => module.source),
    );
    for (const [index, module] of next.entries()) {
        const old = seed[index];
        assert.equal(module.text.includes('"tsonic/'), false, module.source);
        assert.equal(module.revision, old.revision);
        const own = text =>
            text
                .replace(/^import [^\n]* from "tsonic\/core";\n/gm, "")
                .replaceAll(/ from "tsonic\/(core|resources)"/g, "");
        const expected = own(old.text).replace(
            "origins, ImplicitlyCopyable }",
            "origins, Copy as ImplicitlyCopyable }",
        );
        assert.equal(module.text, expected, module.source);
        assert.equal(module.operations.length, module.text.split("export declare function ").length - 1, module.source);
        for (const [at, operation] of module.operations.entries()) {
            const before = old.operations[at];
            const line = (text, start) => text.slice(start, text.indexOf("\n", start));
            assert.match(line(module.text, operation.start), /^export declare function /);
            assert.equal(line(module.text, operation.start), line(old.text, before.start));
            assert.deepEqual({ ...operation, start: 0 }, { ...before, start: 0 });
        }
    }
});

test("target format operations use the offsets of the selected header", () => {
    for (const seed of [true, false]) {
        const { text } = formats(seed);
        assert.equal(text.includes('from "tsonic/core"'), seed);
        assert.equal(text.includes('from "lang:attributes"'), !seed);
        const functions = [
            ["concat", 2],
            ["decimal", 1],
            ["binaryDigits", 3],
            ["integerDigits", 3],
        ];
        const [format] = targetInputs(".", seed).contracts;
        assert.equal(format.text, text);
        assert.equal(format.operations.length, 4);
        for (const [i, [name, arity]] of functions.entries()) {
            assert.equal(format.operations[i].start, text.indexOf("export declare function " + name + "("));
            assert.equal(format.operations[i].parameters.length, arity);
        }
    }
});

test("the seed includes the format declaration in path order and maps each frontend import once", async () => {
    await mkdir(".temp", { recursive: true });
    const root = await mkdtemp(".temp/target-sources-");
    await mkdir(join(root, "src", "writer"), { recursive: true });
    const first = 'import { Collection } from "@project/collection";\nimport type { Id } from "@base/identity/id";\n';
    const last = 'import type { Id } from "@base/identity/id";\nimport { local } from "./local.js";\n';
    await writeFile(join(root, "src", "writer", "out.ts"), last);
    await writeFile(join(root, "src", "writer", "local.ts"), "export const local = 1;");
    await writeFile(join(root, "src", "entry.ts"), first);
    await writeFile(join(root, "src", "notes.txt"), "not a source file");

    const files = [],
        mappings = [];
    await targetSources(
        root,
        (path, bytes, external) => files.push([path, bytes.toString(), external]),
        (specifier, path) => mappings.push([specifier, path]),
    );
    const format = formats();
    assert.deepEqual(files, [
        ["src/entry.ts", first, null],
        ["src/platform/format.ts", format.text, format],
        ["src/writer/local.ts", "export const local = 1;", null],
        ["src/writer/out.ts", last, null],
    ]);
    assert.deepEqual(mappings.toSorted(), [
        ["@base/identity/id", "base/identity/id.ts"],
        ["@project/collection", "project/collection.ts"],
    ]);

    await mkdir(join(root, "src", "platform"));
    await writeFile(join(root, "src", "platform", "format.ts"), "");
    await assert.rejects(targetSources(root, assert.fail, assert.fail), /Duplicate format declaration/);
});

// A position in this fixture counts scalars. Each unit conversion walks the same text independently.
const textModule = `
    export class Position implements Copy {
        readonly text: string;
        readonly index: uint32;
        constructor(text: string, index: uint32) { this.text = text; this.index = index; }

        code(this: Position): uint32 | null {
            let i: uint32 = 0;
            for (const c of this.text) {
                if (i === this.index) return c.code;
                i += 1;
            }
            return null;
        }

        after(this: Position, part: string): Position | null {
            const last = new Position(this.text, this.index + part.end().index);
            return this.text.slice(this, last) === part ? last : null;
        }
    }

    export function end(this: string): Position {
        let count: uint32 = 0;
        for (const c of this) count += 1;
        return new Position(this, count);
    }

    export function slice(this: string, from: Position, to: Position): string {
        let result = "";
        let i: uint32 = 0;
        for (const c of this) {
            if (i === to.index) break;
            if (i >= from.index) result += \`\${c}\`;
            i += 1;
        }
        return result;
    }

    function seek(text: string, part: string, start: uint32, last: boolean): Position | null {
        let match: Position | null = null;
        const count = text.end().index;
        for (let i = start; i < count; i += 1) {
            const at = new Position(text, i);
            if (at.after(part) === null) continue;
            if (!last) return at;
            match = at;
        }
        return match;
    }
    export function find(this: string, part: string, from: Position): Position | null { return seek(this, part, from.index, false); }
    export function findLast(this: string, part: string): Position | null { return seek(this, part, 0, true); }

    function width(code: uint32, bytes: boolean): uint32 {
        if (!bytes) return code < 65536 ? 1 : 2;
        return code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
    }

    function locate(text: string, offset: uint32, bytes: boolean): Position | null {
        let units: uint32 = 0;
        let i: uint32 = 0;
        for (const c of text) {
            if (units === offset) return new Position(text, i);
            units += width(c.code, bytes);
            i += 1;
        }
        return units === offset ? new Position(text, i) : null;
    }

    function measure(text: string, at: Position, bytes: boolean): uint32 {
        let units: uint32 = 0;
        let i: uint32 = 0;
        for (const c of text) {
            if (i === at.index) break;
            units += width(c.code, bytes);
            i += 1;
        }
        return units;
    }
    export function at8(this: string, n: uint32): Position | null { return locate(this, n, true); }
    export function at16(this: string, n: uint32): Position | null { return locate(this, n, false); }
    export function offset8(this: string, p: Position): uint32 { return measure(this, p, true); }
    export function offset16(this: string, p: Position): uint32 { return measure(this, p, false); }
`;

// The host primitives recognize just two bit patterns. Any wrong precision, word or order fails the constant request.
async function checkHost(files) {
    files.set("fixture/text.ts", textModule);
    files.set(
        "frontend/platform/words.ts",
        'export function hashPair(left: uint32, right: uint32): uint32 { throw new Error("unexpected hash"); }',
    );
    files.set("frontend/platform/bits.ts", await readFile("src/platform/bits.ts", "utf8"));
    files.set("frontend/platform/core.ts", "export type { Copy as ImplicitlyCopyable, uint32 };");
    files.set(
        "frontend/platform/bitcast.ts",
        `
        export function bits32(n: float32): uint32 { if (n === 1.5) return 0x3fc0_0000; throw new Error("single"); }
        export function bits64(n: float64): uint64 { if (n === 1.5) return 0x3ff8_0000_0000_0000; throw new Error("double"); }
        export function floatFrom32(n: uint32): float32 { if (n === 0x3fc0_0000) return 1.5; throw new Error("low"); }
        export function floatFrom64(n: uint64): float64 { if (n === 0x3ff8_0000_0000_0001) return 1.5; throw new Error("words"); }`,
    );
    const project = api.createProject(false);
    api.limitSource(project, 16, 100000, 10000, 20);
    api.limitAnalysis(project, 128, 10000000, 1000);
    api.limitEvaluation(project, 1_000_000, 128, 8_000_000);
    for (const [path, source] of files) {
        api.addModule(
            project,
            "test",
            path,
            Buffer.from(source.replaceAll('"@platform/', '"../../../frontend/platform/')),
        );
    }
    api.mapModule(project, "test", "common:text", "test", "fixture/text.ts");
    api.beginAutoImports(project, "test", "tsonic.json", 0, 10);
    api.useAmbient(project, "test", "lang:all", "tsonic.json", 0, 10);
    api.addRoot(project, "test", "test.ts");
    const checked = api.checkSource(project);
    assert.deepEqual(
        [...checked.diagnostics].map(row => [row.code, row.site.module, row.site.line, row.site.column]),
        [],
    );
    assert.deepEqual([checked.issue, checked.limit], [null, null]);
    assert.ok(checked.assembly?.program);
}

test("the ordinary host sources execute for each indexing convention", async () => {
    await assert.rejects(selfBuildSources("other"), /encoding/);
    for (const [encoding, last] of [
        ["utf8", 5],
        ["utf16", 3],
    ]) {
        const files = await selfBuildSources(encoding);
        files.set(
            "test.ts",
            `
            import { unitLength, scalarAt, sliceUnits, startsAt, findUnits, lastUnits } from "./frontend/platform/strings";
            import { packFloat, createFloatCodec } from "./frontend/platform/ieee";
            import { binaryDigits, integerDigits } from "./backend/src/platform/format";
            function verify(): boolean {
                const text = "a😀b";
                const scalar = scalarAt(text, 1);
                if (unitLength(text) !== ${last + 1} || scalarAt(text, 2) !== null || scalar === null || scalar !== 0x1f600)
                    throw new Error("boundaries");
                const middle = sliceUnits(text, 1, ${last});
                if (middle === null || middle !== "😀" || sliceUnits(text, 2, ${last}) !== null
                    || sliceUnits(text, ${last}, 1) !== null || !startsAt(text, 1, "😀") || startsAt(text, 2, "b"))
                    throw new Error("slices");
                const first = findUnits(text, "b", 2);
                const final = lastUnits(text, "b");
                if (first === null || first !== ${last} || final === null || final !== ${last}
                    || findUnits(text, "", 0) !== null || lastUnits(text, "") !== null)
                    throw new Error("search");
                let codec = createFloatCodec();
                const single = packFloat(codec, 1.5, true);
                const pair = packFloat(codec, 1.5, false);
                if (single.word2 !== 0 || single.word3 !== 0x3fc0_0000 || pair.word2 !== 0x3ff8_0000 || pair.word3 !== 0)
                    throw new Error("pack");
                if (binaryDigits(0, 0x3fc0_0000, true) !== "1.5" || binaryDigits(0x3ff8_0000, 1, false) !== "1.5")
                    throw new Error("unpack");
                if (integerDigits(0x8000_0000, 0, true) !== "-9223372036854775808"
                    || integerDigits(0xffff_ffff, 0xffff_ffff, false) !== "18446744073709551615")
                    throw new Error("integer");
                return true;
            }
            const ok = verify();
            export function run(): boolean { return ok; }`,
        );
        await checkHost(files);
    }
});

// Compute the expectations outside the compiler, including the sign of a negative remainder.
function wideCases() {
    const base = 1n << 32n;
    const divisor = (1n << 95n) + 1n;
    const cases = [];
    function wide(n) {
        const words = [];
        for (let m = n < 0n ? -n : n; m; m >>= 32n) {
            words.push(Number(m % base));
        }
        return `new Wide([${words.join(",")}], ${n < 0n})`;
    }
    for (const [a, b] of [
        [0n, 17n],
        [-(base ** 2n), 3n],
        [base ** 2n - 1n, -base],
        [-17n, -13n],
        // An overestimate of the quotient must be corrected by adding back the divisor.
        [divisor * base - 1n, divisor],
        [base ** 7n - base - 1n, base ** 3n + 7n],
        [-(base ** 5n + 73n), base ** 2n + 9n],
        [base ** 3n, -(base ** 2n - 1n)],
    ]) {
        const width = a === 0n ? 0 : (a < 0n ? -a : a).toString(2).length;
        const expressions = [
            ["addWide(a, b)", a + b],
            ["subtractWide(a, b)", a - b],
            ["multiplyWide(a, b)", a * b],
            ["quotientWide(a, b)", a / b],
            ["remainderWide(a, b)", a % b],
            ["andWide(a, b)", a & b],
            ["orWide(a, b)", a | b],
            ["xorWide(a, b)", a ^ b],
            ["invertWide(a)", ~a],
            ["shiftRightWide(a, 37)", a >> 37n],
            ["shiftLeftWide(a, 65)", a << 65n],
            ["shiftRightWide(a, 300)", a >> 300n],
            ["unsignedWide(a, 35)", BigInt.asUintN(35, a)],
            ["signedWide(a, 33)", BigInt.asIntN(33, a)],
            ["wideInteger(wideBits(a))", BigInt.asUintN(128, a)],
        ];
        cases.push(`{
            const a = ${wide(a)};
            const b = ${wide(b)};
            if (wideLength(a) !== ${width}) throw new Error("width");
            ${expressions.map(([op, n]) => `check(${op}, ${wide(n)}, "${op}");`).join("\n")}
        }`);
    }
    return cases.join("\n");
}

test("shared Wide arithmetic matches BigInt across signed word boundaries", async () => {
    const files = await selfBuildSources("utf8");
    files.set(
        "test.ts",
        `
        import { Wide, wideWord, wideInteger, wideBits, wideLength, compareWide, appendDigit, addWide,
            subtractWide, multiplyWide, quotientWide, remainderWide, andWide, orWide, xorWide, invertWide,
            negateWide, shiftLeftWide, shiftRightWide, signedWide, unsignedWide, lowWord, truncateWide
        } from "./frontend/platform/wide";
        function check(a: Wide, b: Wide, op: string): void {
            if (compareWide(a, b) !== 0) throw new Error(op);
        }
        function verify(): boolean {
            ${wideCases()}
            let value = wideWord(429496729);
            appendDigit(value, 10, 6);
            check(value, new Wide([0, 1], false), "digit carry");
            check(signedWide(value, 0), wideWord(0), "zero width");
            if (lowWord(negateWide(wideWord(1))) !== 4294967295) throw new Error("low");
            const truncated = truncateWide(1.5);
            if (truncated === null) throw new Error("truncation");
            check(truncated, wideWord(1), "truncate");
            try { const invalid = quotientWide(value, wideWord(0)); }
            catch (e) { return true; }
            throw new Error("zero divisor");
        }
        const ok = verify();
        export function run(): boolean { return ok; }`,
    );
    await checkHost(files);
});
