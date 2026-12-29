import assert from "node:assert/strict";
import { runSet } from "../run.mjs";
import { Body, Random } from "./bodies.mjs";
import { answer, copied, makers, owned, prelude, probes, questions, sequences, unprobed } from "./values.mjs";

// One random program in four forms that have to give the same result. Two are generic. In the other two each function is
// written out for each of its types. One of each has a guard in every function: a test that could throw and never does, so
// that the compiler cannot leave out what an error needs. The result is a text that ends with "live 0" if every value
// was released once.
const helpers = new Map([
    ["sink", "(u: owned<⟨T⟩>): void { }"],
    ["keep", "(u: owned<⟨T⟩>): void { GUARD note(2); const w = move(u); note(5); }"],
    ["look", "(u: ⟨T⟩): void { GUARD note(8); }"],
    ["later", "async (u: owned<⟨T⟩>): Task<int32> { await none(); return 1; }"],
    ["parts", "* (u: owned<⟨T⟩>): Sequence<int32> { yield 1; try { yield 2; } finally { const w = 1; } yield 3; }"],
]);
const helped = /\b(sink|keep|look|later|parts|probe)<⟨T⟩>/g;
const words = { plain: "function", async: "async function", sequence: "function*" };
const guard = 'if (guard()) throw new Error("g");';
const constant = "function yes(): boolean { return true; }";
const anyProbe =
    "switch (v) { case is<Bad>: note(13); case is<string>: case is<int32>: note(16); case has<{ id: int32 }>: note(17); default: note(14); }";

function helper(name, parameters) {
    const [, async, star, rest] = /^(async )?(\* )?(.*)$/.exec(helpers.get(name));
    return `${async ?? ""}function${star === undefined ? "" : "*"} ${name}${parameters}${rest}`;
}

function probe(name, type, { id, arm }) {
    const note = id === null ? "" : "note(v.id); ";
    return `function ${name}(v: ${type}): void { try { if (${id ?? "!yes()"}) { ${note}const w = 1; } else { note(12); } ${arm} } finally { note(15); } }`;
}

class Program {
    constructor(seed, fixture) {
        this.fixture = fixture;
        const random = new Random(seed);
        this.seed = seed;
        this.copyable = random.below(2) === 0;
        this.kind = ["plain", "async", "sequence"][seed % 3];
        this.values = this.copyable ? copied(fixture) : owned(fixture);
        const count = 2 + random.below(2);
        this.bodies = [];
        for (let i = 0; i < count; i += 1) {
            this.bodies.push(new Body(random, i, this.copyable, this.kind, fixture).parts());
        }
        this.types = [];
        while (this.types.length < 4) {
            const type = random.of(Object.keys(this.values));
            if (!this.types.includes(type)) {
                this.types.push(type);
            }
        }
    }

    // The type of the values for a type argument, and a value of it.
    shape(type) {
        return this.copyable ? type : `${type}[]`;
    }

    value(type) {
        return this.copyable ? this.values[type] : `[${this.values[type]}]`;
    }

    inputs() {
        if (this.kind === "plain") {
            return "(x: mut<⟨T⟩[]>, make: () => origins<⟨T⟩, never>): int32";
        }
        return `(xs: owned<⟨T⟩[]>, mk: owned<Owner<MakerView<⟨T⟩>>>): ${this.kind === "async" ? "Task" : "Sequence"}<int32>`;
    }

    define(name, parameters, body) {
        const text = `${words[this.kind]} ${name}${parameters}${this.inputs()} ${body}`;
        const invoke = this.kind === "plain" ? "make()" : (this.fixture.handles?.invoke ?? "mk.share().f()");
        return text.replaceAll("make()", invoke);
    }

    // The function that uses the last body with each type. `callee` gives the name for a type.
    run(callee) {
        const uses = this.types.map(type =>
            this.kind === "plain" ? this.use(type, callee(type)) : this.start(type, callee(type)),
        );
        const result = this.kind === "async" ? "Task<string>" : "string";
        return `export ${this.kind === "async" ? "async " : ""}function run(): ${result} { let out = "";
${uses.map(use => `{ note(77); try { ${use} } catch (e) { note(99); out += "e "; } }`).join("\n")}
return result(out); }`;
    }

    callback(type) {
        return `(): origins<${this.shape(type)}, never> => ${this.value(type)}`;
    }

    use(type, callee) {
        return `let x: ${this.shape(type)}[] = []; x.push(${this.value(type)}); const r = ${callee}(x, ${this.callback(type)}); out += \`r\${r} \`;`;
    }

    start(type, callee) {
        const shape = this.shape(type),
            value = this.value(type),
            call = `${callee}([${value}], move(m))`;
        const source = this.fixture.handles
            ? `new MakerView<${shape}>(move(${this.callback(type)}))`
            : `new Make${this.types.indexOf(type)}()`;
        const maker = `const m = new Owner<MakerView<${shape}>>(${source});`;
        if (this.kind === "sequence") {
            return `${maker} let n: int32 = 0; for (const r of ${call}) { out += \`\${r} \`; n += 1; if (n > ${this.seed % 7}) break; }`;
        }
        if (this.seed % 5 !== 0) {
            return `${maker} const r = await ${call}; out += \`r\${r} \`;`;
        }
        return `${maker} const r = ${call}; await none(); await none(); note(8);${this.fixture.await("r")}`;
    }

    // Every body with every type is also used from outside, so none is left out.
    entries(callee) {
        const given = this.kind === "plain" ? "(x, make)" : "(move(xs), move(mk))";
        return this.bodies.flatMap((_, i) =>
            this.types.map(
                (type, j) =>
                    `export function e${i}x${j}${this.inputs().replaceAll("⟨T⟩", this.shape(type))} { return ${callee(i, type)}${given}; }`,
            ),
        );
    }

    generic() {
        const bound = this.copyable ? "<T extends Clone>" : "<T>";
        const open = text => text.replace(helped, "$1<T>").replaceAll("⟨T⟩", this.shape("T")).replaceAll("⟨U⟩", "T");
        const spell = parts =>
            parts
                .map(part =>
                    typeof part === "string"
                        ? part
                        : part.call !== undefined
                          ? `f${part.call}<${part.arg}>`
                          : `if (${questions[part.test].text}(${part.on})) { ${spell(part.yes)} } else { ${spell(part.no)} }`,
                )
                .join(" ");
        const last = this.bodies.length - 1;
        return [
            prelude(this.fixture),
            makers(this),
            constant,
            this.copyable ? "" : probe("probe<T>", "T", { id: "has<{ id: int32 }>(v)", arm: anyProbe }),
            ...[...helpers.keys()].map(name => open(helper(name, bound))),
            ...this.bodies.map((parts, i) => open(this.define(`f${i}`, bound, spell(parts)))),
            this.run(type => `f${last}<${type}>`),
            ...this.entries((i, type) => `f${i}<${type}>`),
        ].join("\n");
    }

    written() {
        const closed = new Closed(this),
            last = this.bodies.length - 1;
        const uses = [
            this.run(type => closed.name(`f${last}`, type)),
            ...this.entries((i, type) => closed.name(`f${i}`, type)),
        ];
        return [prelude(this.fixture), makers(this), constant, ...closed.functions(), ...uses].join("\n");
    }
}

// The functions of a program for the types with which they are used.
class Closed {
    constructor(program) {
        this.program = program;
        this.names = new Map();
        this.waiting = [];
    }

    name(callee, type) {
        const key = callee + "|" + type;
        if (!this.names.has(key)) {
            this.names.set(key, `${callee}w${this.names.size}`);
            this.waiting.push({ callee, type, name: this.names.get(key) });
        }
        return this.names.get(key);
    }

    functions() {
        const result = [];
        while (this.waiting.length > 0) {
            result.push(this.write(this.waiting.shift()));
        }
        return result;
    }

    write({ callee, type, name }) {
        if (callee === "probe") {
            return probe(name, type, probes[type] ?? unprobed);
        }
        if (helpers.has(callee)) {
            return this.text(helper(callee, ""), type).replace(callee, name);
        }
        return this.text(
            this.program.define(name, "", this.body(this.program.bodies[Number(callee.slice(1))], type)),
            type,
        );
    }

    text(text, type) {
        return text.replace(helped, (_, callee) => this.name(callee, type)).replaceAll("⟨T⟩", this.program.shape(type));
    }

    body(parts, type) {
        return parts
            .map(part => {
                if (typeof part === "string") {
                    return this.text(part, type);
                }
                if (part.call !== undefined) {
                    return this.name(
                        "f" + part.call,
                        part.arg === "⟨U⟩" ? type : part.arg.replaceAll("⟨T⟩", this.program.shape(type)),
                    );
                }
                const known = answer(part.test, type);
                if (known !== null) {
                    return `if (yes()) { ${this.body(known ? part.yes : part.no, type)} }`;
                }
                return `if (${questions[part.test].text}(${part.on})) { ${this.body(part.yes, type)} } else { ${this.body(part.no, type)} }`;
            })
            .join(" ");
    }
}

export function formsOf(seed, fixture = sequences) {
    const program = new Program(seed, fixture),
        generic = program.generic(),
        written = program.written();
    const plain = text => text.replaceAll("GUARD ", ""),
        guarded = text => text.replaceAll("GUARD", guard);
    return {
        generic: plain(generic),
        "generic with guards": guarded(generic),
        written: plain(written),
        "written with guards": guarded(written),
    };
}

// Reconstruct the expected number from the individual observations. A missing
// end and a double release cannot cancel each other in this model.
function checkTrace(text, name) {
    const match = /\[(-?\d+(?:,-?\d+)*),\] (\d+) live 0$/.exec(text);
    assert.ok(match, name + " " + text);
    const live = new Set();
    let next = 1,
        hash = 0;
    for (const event of match[1].split(",").map(Number)) {
        if (event < 0) {
            assert.equal(-event, next, name + " birth");
            live.add(next++);
        } else {
            const value = Math.floor(event / 2);
            if (event % 2) {
                assert.ok(live.delete(value), name + " invalid release " + value);
            }
            hash = (31 * hash + value) % 1000003;
        }
    }
    assert.equal(live.size, 0, name + " objects still live");
    assert.equal(Number(match[2]), hash, name + " running number");
}

// The four bodies have the same trace. Closing the sequence of seed seven would suspend.
export async function compareForms(compiler, size, options, fixture = sequences) {
    const groups = [];
    function* programs() {
        for (let seed = 1; seed <= size; seed += 1) {
            const group = [];
            for (const [form, source] of Object.entries(formsOf(seed, fixture))) {
                const name = "forms " + seed + " " + form;
                const refused = seed !== 7 ? null : Array(form.startsWith("generic") ? 1 : 4).fill("CLOSE01");
                group.push(name);
                yield { name, source, turn: true, boundary: true, refused };
            }
            assert.equal(group.length, 4);
            if (seed !== 7) {
                groups.push(group);
            }
        }
    }
    const { answers, counts } = await runSet(compiler, programs(), options);
    if (options?.prepareOnly) {
        assert.equal(counts.programs - counts.refused, groups.length * 4);
        return counts;
    }
    assert.equal(counts.calls, groups.length * 4);
    for (const group of groups) {
        let first;
        for (const name of group) {
            assert.ok(answers.has(name), name);
            const [result] = answers.get(name);
            checkTrace(result.gives, name);
            first ??= result;
            assert.deepEqual(result, first, name + " differs from the other forms");
        }
    }
    return { first: 1, last: size, ...counts };
}
