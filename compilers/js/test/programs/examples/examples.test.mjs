import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { compile, execute, run } from "../../support/project.mjs";

function sources(subject, ...modules) {
    return Object.fromEntries(
        modules.map(name => [
            name + ".ts",
            readFileSync(new URL("../../../examples/" + subject + "/" + name + ".ts", import.meta.url), "utf8"),
        ]),
    );
}

// Resolve re-exports through the manifest. Pass mutable arguments according
// to each published convention, so callers never rely on a module ordinal.
function client(subject, root, names, body, ...others) {
    test("example " + root, () => {
        const { cwd, manifest } = compile(sources(subject, root, ...others), {
            root: root + ".ts",
            names,
            dependencies: { "@tsonic/common": "*" },
        });
        assert.deepEqual(manifest.exports.map(e => e.name).sort(), [...names].sort());
        const imports = manifest.exports
            .map(({ name, module }) => "import { " + name + ' } from "./out/' + module + '";')
            .join("\n");
        const script = `
            import assert from "node:assert/strict";
            ${imports}
            const entries = ${JSON.stringify(manifest.exports)};
            function given(name, value) {
                const mode = entries.find(entry => entry.name === name).parameters[0];
                if (mode === "Direct") return [value];
                assert.equal(mode, "Location");
                return [[value], 0];
            }
            ${body}
        `;
        assert.equal(execute(cwd, script).stdout, "");
    });
}

const levels = `
    const pair = {left: 40, right: 44};
    balance(...given("balance", pair), 2);
    assert.deepEqual(pair, {left: 42, right: 44});
`;
const ramp = name => `
    const cursor = {position: 1, step: 0.5};
    const block = ${name}(...given("${name}", cursor));
    assert.equal(block.length, 128);
    assert.equal(sampleAt(block, 0), 1);
    assert.equal(sampleAt(block, 127), 64.5);
    assert.equal(sampleAt(block, 128), 0);
    assert.equal(cursor.position, 65);
`;
client("audio", "levels", ["balance"], levels);
client("audio", "ramp", ["block128", "sampleAt"], ramp("block128"));
client(
    "audio",
    "audio",
    ["balance", "amplify", "renderBlock", "sampleAt"],
    levels +
        ramp("renderBlock") +
        `
    const channel = {level: 40};
    amplify(...given("amplify", channel), 2);
    assert.equal(channel.level, 42);
`,
    "levels",
    "selector",
    "ramp",
);

client(
    "geometry",
    "geometry",
    ["areaOf"],
    `
    assert.equal(areaOf(7, 6), 42);
    assert.equal(areaOf(7, 7), 49);
`,
);
client(
    "geometry",
    "transform",
    ["translate", "scale"],
    `
    assert.equal(translate(40, 2), 42);
    assert.equal(scale(7)(6), 42);
`,
);
client(
    "measurements",
    "measurement",
    ["percent"],
    `
    assert.equal(percent(143, false), 100);
    assert.equal(percent(-3, false), 0);
    assert.equal(percent(42, true), 42);
`,
);
client(
    "geometry",
    "points",
    ["shift"],
    `
    const line = {first: {x: 40, y: 1}, second: {x: 50, y: 2}};
    const next = shift(line, 2);
    assert.deepEqual([next.first.x, next.second.x], [42, 52]);
    assert.deepEqual([line.first.x, line.second.x], [40, 50]);
`,
);
client(
    "measurements",
    "column",
    ["adjust"],
    `
    const row = Array(8).fill(40);
    adjust(...given("adjust", row), 7, 2);
    assert.equal(row[7], 42);
    assert.throws(() => adjust(...given("adjust", row), 8, 1), {category:"Bounds"});
`,
);
client("measurements", "reader", ["total"], "assert.equal(total(40, 2), 42);");
client(
    "resources",
    "reservation",
    ["start"],
    `
    assert.equal(start(42, true), 0);
    assert.equal(start(42, false), 42);
`,
);
client(
    "resources",
    "session",
    ["record"],
    `
    const stats = {completed: 0, samples: 0};
    record(...given("record", stats), true, 84, 2);
    assert.throws(() => record(...given("record", stats), true, 84, 0), {category:"ZeroDivisor"});
    assert.equal(stats.completed, 2);
    assert.equal(stats.samples, 42);
`,
);
client(
    "resources",
    "meter",
    ["meter", "observe", "update", "read", "retain", "close", "closeWeak"],
    `
    const strong = meter(40);
    const weak = observe(strong);
    const saved = retain(strong);
    update(strong, 42);
    close(strong);
    assert.equal(read(weak), 42);
    close(saved);
    assert.equal(read(weak), null);
    closeWeak(weak);
`,
);
client(
    "audio",
    "mix",
    ["mix", "silence", "addTrack", "snapshot", "samples", "close"],
    `
    const stereo = [{left: 1, right: 2}];
    mix(stereo, 0, 2, 3);
    assert.deepEqual([stereo[0].left, stereo[0].right], [3, 5]);
    const out = [silence()];
    const original = snapshot(out[0]);
    addTrack(out, 0, stereo[0]);
    assert.equal(samples(original).left, 0);
    assert.equal(samples(out[0]).right, 5);
    close(original);
    close(out[0]);
`,
);
client(
    "measurements",
    "series",
    ["range", "offset"],
    `
    const seq = range(2);
    assert.equal(seq.next().value, 0);
    assert.equal(seq.next().value, 1);
    assert.equal(seq.next().done, true);
    assert.equal(await offset(40, 2), 42);
`,
);

test("example application launches from its own directory", () => {
    const { cwd } = compile(sources("application", "main", "tick"));
    assert.equal(run(cwd, ["out/start.mjs"]).stdout, "");
});

test("the command explains primary and related source locations and invalid bytes", () => {
    const bad = "export function main():void{}\nfunction answer(width:uint32):boolean{return width;}";
    const { stderr } = compile({ "main.ts": bad }, { reject: /BODY02 expected boolean found uint32/ });
    assert.match(stderr, /main\.ts:2:\d+ BODY02/);
    assert.match(stderr, /related main\.ts:2:\d+/);
    compile({ "main.ts": Uint8Array.of(255) }, { reject: /main\.ts IN05 utf8 .*UTF-8/ });
});

test("the drop diagnostic also explains failure leaving cleanup", () => {
    compile(
        {
            "main.ts": `
        import { drop } from "lang:classes";
        class Item {
            n:int32;
            constructor(n:int32) { this.n=n; }
            @drop drop(this:mut<Item>):void { const x=1/this.n; }
        }
        export function main():void {}
    `,
        },
        { reject: /DROP03.*prevent errors from escaping/ },
    );
});

test("the command points to unknown escapes and the first token of a split return", () => {
    compile(
        { "main.ts": 'export function main():void {\n  "a\\q";\n}' },
        { reject: /main\.ts:2:5 SYN11.*Unknown string escape.*double the backslash/ },
    );
    compile(
        { "main.ts": "export function main():void {\n  return\n  1;\n}" },
        { reject: /main\.ts:3:3 SYN12.*same line as return.*return; for a bare return/ },
    );
});
