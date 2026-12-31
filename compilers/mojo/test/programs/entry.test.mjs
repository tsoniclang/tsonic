import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import * as api from "@tsonic/mojo";
import { runMojo, scratch } from "../support/build.mjs";

const { limits } = await import(new URL("../test/cases/read.mjs", import.meta.resolve("@tsonic/host/build")));

function twice(expected) {
    return `import { int32 } from "lang:numbers";
import { Error } from "lang:basics";

function twice(n: int32): int32 { return n + n; }

export function main(): void {
    if (twice(21) !== ${expected}) {
        throw new Error("answer");
    }
}
`;
}

function compile(text) {
    const input = api.createProject(true);
    api.limitSource(input, limits.modules, limits.bytes, limits.nodes, limits.diagnostics);
    api.limitAnalysis(input, limits.depth, limits.work, limits.instances);
    api.limitEvaluation(input, limits.evaluationSteps, limits.evaluationFrames, limits.evaluationBytes);
    api.addModule(input, "app", "main.ts", Buffer.from(text));
    api.nameModule(input, "main.ts", "main.ts", "main.ts");
    api.addRoot(input, "app", "main.ts");
    const checked = api.checkSource(input);
    assert.ok(checked.assembly, JSON.stringify(checked.issue ?? checked.limit ?? checked.diagnostics));
    const { project, diagnostic } = api.emitMojo(checked.assembly, api.createOptions());
    assert.equal(diagnostic, null, diagnostic?.message);
    return project;
}

function execute(project) {
    const folder = scratch("entry");
    for (const file of project.files) {
        const path = join(folder, file.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, file.text);
    }
    return runMojo(join(folder, "start.mojo"), ["-I", resolve("dist/mojo")]);
}

function run(text) {
    return execute(compile(text));
}

test("escaping text shares one immutable program key without an executor", () => {
    const source = word => `import { Error } from "lang:basics";
import { borrow } from "lang:ownership";

const fallback = "${word} is longer than a short string";
function choose(s: string, take: boolean): borrow<string, s> {
    return take ? s : fallback;
}

export function main(): void {
    const local = "local";
    const selected: borrow<string> = choose(local, false);
    if (selected !== "${word} is longer than a short string" || choose(local, true) !== "local") {
        throw new Error("wrong loan");
    }
}
`;
    const key = project => {
        const keys = project.files.filter(file => file.path === "tsonic_constants.mojo");
        assert.equal(keys.length, 1);
        return keys[0].text;
    };
    const first = compile(source("first"));
    assert.equal(key(first), key(compile(source("first"))));
    assert.notEqual(key(first), key(compile(source("other"))));
    const output = first.files.map(file => file.text).join("\n");
    assert.match(output, /constantplace\[String, programkey \+ "constant_\d+",/);
    assert.doesNotMatch(output, /\.keep\(|tsonic_runtime\.loop/);
    const result = execute(first);
    assert.equal(result.code, 0, result.errors);
    assert.equal(result.out, "");
    assert.equal(result.errors, "");
});

test("explicit modular operations retain their selected width", () => {
    const result = run(`import { uint8, uint32 } from "lang:numbers";
import { Error } from "lang:basics";
import { wrappingAdd as add, wrappingSubtract as sub, wrappingMultiply as mul,
         wrappingNegate as neg, wrappingPower as power } from "lang:arithmetic";

function testWord(x:uint8, n:uint32):uint8 {
    return sub(add(mul(x, x), power(x, n)), neg(x));
}
export function main(): void {
    if (testWord(255, 256) !== 1) { throw new Error("modular arithmetic"); }
}
`);
    assert.equal(result.code, 0, result.errors);
    assert.equal(result.errors, "");
});

test("synchronous entry calls the program and reports an escaping error at its origin", () => {
    const ok = run(twice(42));
    assert.equal(ok.code, 0, ok.errors);
    assert.equal(ok.out, "");
    assert.equal(ok.errors, "");
    const failed = run(twice(41));
    assert.equal(failed.code, 1);
    assert.equal(failed.out, "");
    assert.match(failed.errors, /^Error: answer\n +at main\.ts:8:15\n$/);
});

test("failure.host selects the active code and failure.claim marks the same error only once", () => {
    const failed = run(`import { int32, uint32 } from "lang:numbers";
import { Error } from "lang:basics";
import { attr, native } from "lang:attributes";

attr(native({ runtime: "failure.host", thread: "any", requires: "nothing", fails: true, ends: false, reenters: false }), {
    kind: native({ escapes: "no" }),
    code: native({ escapes: "no" }),
    message: native({ escapes: "no" }),
    place: native({ escapes: "no" }),
});
declare function raise(kind: uint32 | null, code: int32 | string | null, message: string, place: string): never;

attr(native({ runtime: "failure.claim", thread: "any", requires: "nothing", fails: false, reenters: false }), {
    error: native({ escapes: "no", writes: ["contents", "none"] }),
});
declare function claim(error: mut<Error>): boolean;

function offered(code: int32 | string | null): void {
    try {
        raise(0, code, "first", "inside");
    } catch (error) {
        if (error.message !== "first" || !claim(error) || claim(error)) {
            throw new Error("claim failed");
        }
    }
}

export function main(): void {
    offered(null);
    offered(0);
    offered("");
    raise(null, null, "last", "outside");
}
`);
    assert.equal(failed.code, 1);
    assert.equal(failed.out, "");
    assert.match(failed.errors, /^Error: last\n +at outside\n$/);
});

test("a checked clone method runs without granting native field copies", () => {
    const project = compile(`import { Clone } from "lang:capabilities";
import { operators } from "lang:arithmetic";
import { Error } from "lang:basics";

class Token implements Clone {
    readonly text: string;
    constructor(text: string) { this.text = text; }
    [operators.clone](this: Token): Token {
        return new Token(this.text + "!");
    }
}

export function main(): void {
    const original = new Token("a");
    const copy = original.clone();
    if (copy.text !== "a!" || original.text !== "a") {
        throw new Error("clone");
    }
}
`);
    const declaration = project.files
        .flatMap(file => file.text.split("\n"))
        .find(line => line.startsWith("struct Token("));
    assert.ok(declaration);
    assert.doesNotMatch(declaration, /Copyable/);
    const result = execute(project);
    assert.equal(result.code, 0, result.errors);
});

test("numeric list constants preserve element order, width and signed zero", () => {
    const items = (count, values) => Array.from({ length: count }, (_, i) => values[i % values.length]).join(", ");
    const project = compile(`import { int32, uint8, float64 } from "lang:numbers";
import { Error } from "lang:basics";

const small: uint8[] = [${items(511, ["0", "255"])}];
const bytes: uint8[] = [${items(512, ["255", "128", "0"])}];
const numbers: int32[] = [${items(513, ["-2147483648", "0", "2147483647"])}];
const fractions: float64[] = [${items(512, ["-0.0", "1.25"])}];

export function main(): void {
    if (small[1] !== 255 || bytes[0] !== 255 || bytes[2] !== 0 || bytes[511] !== 128) {
        throw new Error("byte order");
    }
    if (numbers[0] !== -2147483648 || numbers[512] !== 2147483647) {
        throw new Error("signed limits");
    }
    if (fractions[0] !== 0.0 || fractions[511] !== 1.25) {
        throw new Error("fractions");
    }
}
`);
    const output = project.files.map(file => file.text).join("\n");
    assert.equal(output.match(/numerictable\[DType\.uint8\]/g)?.length, 1);
    assert.match(output, /80000000000000003ff4000000000000/);
    const result = execute(project);
    assert.equal(result.code, 0, result.errors);
});
