import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { addedTo } from "./added.mjs";
import { compare } from "./comparison/compare.mjs";
import { corpusRules, projectOf, readCases, readFileOfCases } from "./read.mjs";
import { part } from "./runner.mjs";
import { textOf } from "./text.mjs";
import { called } from "./values.mjs";

async function readRules(...groups) {
    await mkdir(".temp", { recursive: true });
    const folder = await mkdtemp(".temp/case-reader-");
    const rules = groups.map((cases, i) => ({ rule: "rule " + i, cases }));
    const path = join(folder, "probe.json");
    await writeFile(path, JSON.stringify({ rules }));
    return readFileOfCases(pathToFileURL(folder + "/"), "probe");
}

test("a JavaScript result describes one observation of a refused start", async () => {
    const row = { name: "start", library: true, source: "", turn: true, boundary: true, accepted: ["run"] };
    const calls = js => [{ call: "run", throws: "release failed", js }];
    await assert.rejects(readRules([{ ...row, calls: calls({ gives: 0 }) }]), /js needs one result/);
    for (const invalid of [null, {}, { with: [] }, { gives: 0, throws: "both" }, { throws: 1 }]) {
        await assert.rejects(readRules([{ ...row, refuseStart: true, calls: calls(invalid) }]), /js needs one result/);
    }
});

test("the parts of a divided run have every case exactly once", () => {
    const cases = Array.from({ length: 11 }, (_, index) => index);
    assert.deepEqual(part(cases, undefined), cases);
    for (const count of [1, 3, 11, 12]) {
        const parts = Array.from({ length: count }, (_, index) => part(cases, index + 1 + "/" + count));
        assert.deepEqual(
            parts.flat().sort((a, b) => a - b),
            cases,
        );
    }
    for (const wrong of ["", "0/3", "4/3", "1", "1/0", "1/3/5", "a/b"]) {
        assert.throws(() => part(cases, wrong), /TSONIC_CASE_PART is/);
    }
});

test("a target reading one corpus file gets the same ambient imports as the shared runner", async () => {
    const folder = new URL("corpus/", import.meta.url);
    const rows = await readFileOfCases(folder, "concurrency/waiting/wait-and-close");
    const row = rows.find(row => row.content.name === "sequence-regions-at-suspensions");
    assert.deepEqual(row.content.ambient, { app: ["lang:all"] });
});

test("only the exact program files read by the corpus count as referenced", async () => {
    await mkdir(".temp", { recursive: true });
    for (const extra of ["p/name/app/spare.ts", "p/name.ts", "unused.tsonic.ts", "p/extra.ts"]) {
        const folder = await mkdtemp(".temp/case-inventory-");
        const base = pathToFileURL(folder + "/");
        await mkdir(join(folder, "p/name/app"), { recursive: true });
        const modules = [
            { instance: "app", module: "entry" },
            { instance: "app", module: "lib", text: { parts: [{ repeat: { file: "shared.tsonic.ts" }, times: 1 }] } },
        ];
        const cases = [{ name: "name", modules, accepted: true }];
        await writeFile(join(folder, "p.json"), JSON.stringify({ rules: [{ rule: "files", cases }] }));
        await writeFile(join(folder, "shared.tsonic.ts"), "export function read(): void {}");
        await assert.rejects(corpusRules(base), { code: "ENOENT" });
        await writeFile(join(folder, "p/name/app/entry.ts"), "export function main(): void {}");
        assert.equal((await corpusRules(base)).length, 1);
        await writeFile(join(folder, extra), "not in the case");
        await assert.rejects(corpusRules(base), { message: extra + ": no case has this program" });
    }
});

test("a case name is unique across rules of one file", async () => {
    const first = { name: "one", source: "", accepted: [] };
    const second = { ...first, name: "two" };
    const rows = await readRules([first], [second]);
    assert.deepEqual(
        rows.map(row => row.name),
        ["probe:one", "probe:two"],
    );
    await assert.rejects(readRules([first], [first]), /probe:one: second case with this name/);
});

test("a single source defaults to an application with only its own root and the reference limits", () => {
    const text = "export function main(): void {}";
    const project = projectOf({ source: text });
    assert.deepEqual(project, {
        modules: [
            {
                instance: "app",
                module: "entry",
                logical: "entry.ts",
                path: "src/entry.ts",
                form: false,
                text,
                bytes: Buffer.from(text),
            },
        ],
        roots: [["app", "entry"]],
        library: false,
        maps: [],
        settings: [],
        ambients: [],
        statements: [],
        libraries: [],
        limits: {
            modules: 4096,
            bytes: 67108864,
            nodes: 4000000,
            diagnostics: 10000,
            depth: 512,
            work: 500000000,
            instances: 100000,
            evaluationSteps: 10000000,
            evaluationFrames: 256,
            evaluationBytes: 33554432,
        },
    });
    const changed = projectOf({ source: text, limits: { bytes: 1 } });
    assert.deepEqual(changed.limits, { ...project.limits, bytes: 1 });
});

test("a group, a file and a case select whole path components, including the last one", async () => {
    const file = "code/text-positions",
        name = file + ":two-wrappers-behind-astral-text";
    const group = (await readCases(["code"])).map(row => row.name);
    assert.ok(group.includes(name));
    assert.ok(group.some(key => !key.startsWith(file + ":")));
    assert.deepEqual(
        (await readCases([file, name])).map(row => row.name),
        group.filter(key => key.startsWith(file + ":")),
    );
    assert.deepEqual(
        (await readCases([name])).map(row => row.name),
        [name],
    );
    await assert.rejects(readCases([name.slice(0, -1)]), /no such case/);
});

test("the comparison distinguishes order, exact requests and absent issue fields", () => {
    const project = projectOf({ source: "" });
    const accepted = { accepted: ["one", "two"] };
    assert.deepEqual(compare(project, { accepted: true }, accepted), []);
    assert.equal(compare(project, accepted, { accepted: ["two", "one"] }).length, 1);
    const limited = { dimension: "bytes", used: 0, requested: "9007199254740993" };
    const actual = { limited: { ...limited, requested: "9007199254740992" } };
    assert.match(compare(project, { limited }, actual)[0], /limited requested/);
    const invalid = { code: "IN01", field: "project" };
    assert.deepEqual(compare(project, { invalid }, { invalid: { ...invalid, item: null } }), []);
    assert.match(compare(project, { invalid }, { invalid: { ...invalid, item: 0 } })[0], /invalid item/);
});

test("calls convert nested arrays in both directions and wait for the result or failure", async () => {
    const encoded = [
        1,
        2.5,
        { integer: "9007199254740993" },
        ...["NaN", "Infinity", "-Infinity", "-0"].map(float => ({ float })),
    ];
    const decoded = [1, 2.5, 9007199254740993n, NaN, Infinity, -Infinity, -0];
    const outcome = async task => await task;
    const reply = await called(
        async values => {
            assert.deepEqual(values, [decoded]);
            return values;
        },
        [[encoded]],
        outcome,
    );
    assert.deepEqual(reply, { gives: [encoded] });
    assert.deepEqual(await called(async () => {}, [], outcome), {});
    assert.deepEqual(
        await called(
            async () => {
                throw new Error("Division by zero");
            },
            [],
            outcome,
        ),
        { throws: "Division by zero" },
    );
});

test("a program and each module are read from the files that the names give", async () => {
    await mkdir(".temp", { recursive: true });
    const folder = await mkdtemp(".temp/case-programs-"),
        text = "\u{1f642}\r\nend";
    await mkdir(join(folder, "probe/several/app"), { recursive: true });
    await writeFile(join(folder, "probe/one.ts"), text);
    await writeFile(join(folder, "probe/several/app/entry.ts"), text);
    const several = {
        name: "several",
        modules: [
            { instance: "app", module: "entry" },
            { instance: "app", module: "b", bytes: "/w==" },
        ],
        accepted: [],
    };
    await writeFile(
        join(folder, "probe.json"),
        JSON.stringify({ rules: [{ rule: "r", cases: [{ name: "one", accepted: [] }, several] }] }),
    );
    const [one, two] = await readFileOfCases(pathToFileURL(folder + "/"), "probe");
    assert.equal(one.content.source, text);
    assert.deepEqual(two.content.modules, [{ ...several.modules[0], text }, several.modules[1]]);
});

test("the case reader rejects unknown fields and requires one input and one expectation", async () => {
    const base = { name: "one", source: "", accepted: [] };
    for (const [fields, reason] of [
        [{ misspelled: true }, /unknown field misspelled/],
        [{ accepted: undefined, refused: [{ spellingError: "typo" }] }, /unknown detail spellingError/],
        [{ limits: { calls: 2 } }, /unknown limit calls/],
        [{ cuts: ["calls"] }, /unknown limit calls/],
        [{ accepted: undefined }, /needs one expectation/],
        [{ refused: [] }, /needs one expectation/],
        [{ source: undefined }, /no such file.*probe\/one\.ts/],
        [{ modules: [] }, /needs a source or modules/],
        [{ calls: [] }, /calls need an accepted library/],
        [{ library: true, calls: [] }, /calls must be a nonempty list/],
        [{ library: true, calls: [{ call: "absent" }] }, /calls absent/],
        [
            { accepted: ["f"], library: true, calls: [{ call: "f", evaluation: "other" }] },
            /unknown evaluation code other/,
        ],
    ]) {
        await assert.rejects(readRules([{ ...base, ...fields }]), reason);
    }
});

test("the case reader checks excerpts of the finding, related places and applications", async () => {
    const source = "🙂" + "a".repeat(41) + "!";
    const site = { at: "!", start: 43, end: 44 };
    const row = {
        code: "BODY04",
        at: "a".repeat(40) + "…",
        start: 2,
        end: 43,
        related: [site],
        applications: [{ ...site, name: "make" }],
    };
    const read = fields => readRules([{ name: "one", source, refused: [{ ...row, ...fields }] }]);
    assert.equal((await read({})).length, 1);
    await assert.rejects(read({ at: "a".repeat(41) }), /wrong text at 2/);
    await assert.rejects(read({ related: [{ ...site, at: "?" }] }), /wrong text at 43/);
    await assert.rejects(read({ applications: [{ ...site, name: "make", at: "?" }] }), /wrong text at 43/);
});

test("turn and boundary add a module only to a single source", async () => {
    const modules = [
        { instance: "app", module: "entry", text: "" },
        { instance: "app", module: "extra", text: "" },
    ];
    for (const field of ["turn", "boundary"]) {
        const base = { name: field, accepted: [], [field]: true };
        const [row] = await readRules([{ ...base, source: "" }]);
        const project = projectOf(row.content);
        assert.deepEqual(
            project.modules.map(m => [m.instance, m.module]),
            [
                ["app", "entry"],
                ["app", field],
            ],
        );
        await assert.rejects(readRules([{ ...base, modules }]), /needs true and a single source/);
    }
});

test("a repeated part accepts source lines and substitutes the position in each", () => {
    const repeat = ["a{i}", "b{i+1}", "c{2-i}"];
    assert.equal(textOf({ parts: [{ repeat, times: 2 }] }), "a0\nb1\nc2a1\nb2\nc1");
});

test("repeating a module preserves forms, source lines and declaration facts", () => {
    const repeat = {
        instance: "app",
        module: "m{i}",
        form: true,
        text: [
            'import { attr, native } from "lang:attributes";',
            "attr(native({ fails: false }));",
            "export declare function f{i}(): int32;",
            "",
        ],
    };
    const { modules } = projectOf({ modules: [{ repeat, times: 2 }] });
    assert.equal(modules.length, 2);
    for (const [i, row] of modules.entries()) {
        assert.equal(row.module, "m" + i);
        assert.equal(row.form, true);
        assert.equal(row.text, repeat.text.join("\n").replace("{i}", String(i)));
        assert.equal(row.bytes.toString(), row.text);
    }
});

test("a comma in a module key cannot change the source of a finding", () => {
    const a = ["p,q", "r"],
        b = ["p", "q,r"];
    const text = "export function g(): int32 { switch (true) { default: return 1; } }";
    const modules = [
        { instance: a[0], module: a[1], text },
        { instance: b[0], module: b[1], text: "export function f(): int32 { return missing; }" },
    ];
    const start = text.indexOf("switch");
    const row = { code: "SYN06", module: b, start, end: start + 6, related: [] };
    const project = projectOf({
        modules: [{ ...modules[0], text: "export function g(): void {}" }, modules[1]],
        roots: [a, b],
    });
    const outcome = { refused: [row] };
    assert.deepEqual(addedTo({ check: () => outcome }).check(project), outcome);
    assert.equal(compare(project, outcome, { refused: [{ ...row, module: a }] }).length, 1);
});

test("a current result must give every requested diagnostic detail", () => {
    const project = projectOf({ source: "x" });
    const rejected = { code: "BODY04", start: 0, end: 1, related: [] };
    const expected = { refused: [{ ...rejected, actualSource: "X<-1>", reason: "no copy", spelling: "x" }] };
    assert.equal(compare(project, expected, { refused: [rejected] }).length, 3);
    for (const field of ["actualSource", "reason", "spelling"]) {
        const changed = { ...expected.refused[0], [field]: "different" };
        assert.equal(compare(project, expected, { refused: [changed] }).length, 1);
    }
    assert.equal(expected.refused[0].actualSource, "X<-1>");
    assert.deepEqual(compare(project, expected, expected), []);
});

test("only a missing module defaults to the first root, also for related places", () => {
    const other = ["app", "other"],
        first = ["app", "first"];
    const modules = [other, first].map(([instance, module]) => ({ instance, module, text: "x" }));
    const project = projectOf({ modules, roots: [first, other] });
    const place = { start: 0, end: 1 };
    const row = { ...place, code: "BODY04", related: [place] };
    const expected = { refused: [row] };
    const view = (module, related) =>
        compare(project, expected, { refused: [{ ...row, module, related: [{ ...place, module: related }] }] });
    assert.deepEqual(view(first, first), []);
    assert.equal(view(other, first).length, 1);
    assert.equal(view(first, other).length, 1);
});

test("a second module keeps its form and declarations alongside project-wide descriptions", () => {
    const entry = { instance: "app", module: "entry", text: "export function main(): void {}" };
    const extra = {
        instance: "app",
        module: "extra",
        text: 'import { attr, native } from "lang:attributes"; attr(native({ fails: false })); export declare function read(): void;',
        form: true,
    };
    const project = projectOf({
        modules: [entry, extra],
        ambient: { app: ["meter"] },
        libraries: [{ instance: "lib", module: "meter" }],
    });
    assert.equal(project.modules[1].form, true);
    assert.equal(project.modules[1].text, extra.text);
    assert.equal(project.ambients[0].specifier, "meter");
    assert.equal(project.libraries[0].module, "meter");
});
