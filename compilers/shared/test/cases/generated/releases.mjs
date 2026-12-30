import { items, owner, releaseOrder } from "../../support/owners.mjs";
import assert from "node:assert/strict";
import { runSet } from "./run.mjs";

// Random programs that release nested values of which some fail, with the result that the order of release gives.

// The first yield always succeeds. Only releasing the suspended sequence runs its finalizer.
export function closing(message) {
    return {
        type: "Sequence<int32>",
        start: `import { started } from "./boundary";
function* pending(): Sequence<int32> { try { yield 1; } finally { throw new Error(${JSON.stringify(message)}); } }
function start(): Sequence<int32> { return started(pending()); }`,
    };
}

export const sequences = {
    modules: { boundary: true },
    source: `import { started } from "./boundary";
function* pending(observe: owned<boolean>, id: owned<int32>, bad: owned<boolean>): Sequence<int32> {
    try { yield 0; } finally {
        if (observe) record(id);
        if (bad) throw new Error(\`\${id}\`);
    }
}
function fail(id: int32): Sequence<int32> { return started(pending(false, id, true)); }
class Wait {
    items: Sequence<int32>;
    constructor(id: int32, bad: boolean) { this.items = started(pending(true, id, bad)); }
}`,
};

// Hook logs at entry and can fail during local release. Wait logs and can fail during field release.
export function base(fixture) {
    return `${fixture.source}
import { wrappingAdd, wrappingMultiply } from "lang:arithmetic";
import { record, notes } from "./boundary";
${items}
${owner}
function trace(): int32 {
    let value: int32 = 0;
    for (const id of notes()) value = wrappingAdd(wrappingMultiply(value, 31), id);
    return value;
}
class Hook {
    id: int32; bad: boolean;
    constructor(id: int32, bad: boolean) { this.id = id; this.bad = bad; }
    @drop end(this: mut<Hook>): void { record(this.id); if (this.bad) { const failure = fail(this.id); } }
}
`;
}

export const hash = order => order.reduce((sum, row) => (Math.imul(sum, 31) + row.id) | 0, 0);
// The error that arrives is that of the last release that fails.
export const error = order => order.findLast(row => row.bad)?.id ?? null;

class Programs {
    constructor(seed) {
        this.state = seed;
        this.count = 0;
        this.lines = [];
    }

    below(limit) {
        this.state = (Math.imul(this.state ^ (this.state >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
        return ((this.state ^ (this.state >>> 13)) >>> 0) % limit;
    }

    // A type with a function that makes a value of it: its text, and what its release does, in order.
    type(depth, union = true) {
        const forms = [
            "class",
            "hooked",
            "record",
            "list",
            "array",
            "map",
            "shared",
            ...(union ? ["optional", "union"] : []),
        ];
        const form = depth === 0 ? "leaf" : forms[this.below(forms.length)];
        if (form === "leaf") {
            return this.leaf(this.below(2) === 0 ? "Hook" : "Wait");
        }
        if (form === "class" || form === "hooked") {
            return this.owner(depth, form === "hooked");
        }
        const inside = this.type(depth - 1, form !== "optional" && form !== "union"),
            one = `(${inside.text})`;
        const several = make => () => {
            const rows = [inside.value(), inside.value()];
            return { text: make(rows.map(row => row.text)), order: releaseOrder(rows).flatMap(row => row.order) };
        };
        if (form === "list") {
            return { text: `${one}[]`, value: several(rows => `[${rows.join(", ")}]`) };
        }
        if (form === "array") {
            return { text: `${one}[2]`, value: several(rows => `[${rows.join(", ")}]`) };
        }
        if (form === "map") {
            return { text: `Items<${inside.text}>`, value: several(rows => this.map(inside.text, rows)) };
        }
        if (form === "shared") {
            return {
                text: `Owner<${inside.text}>`,
                value: () => {
                    const { text, order } = inside.value();
                    return { text: `new Owner<${inside.text}>(${text})`, order };
                },
            };
        }
        if (form === "record") {
            const second = this.leaf("Hook");
            return {
                text: `{ x: ${inside.text}, y: ${second.text} }`,
                value: () => {
                    const [x, y] = [inside.value(), second.value()];
                    return { text: `{ x: ${x.text}, y: ${y.text} }`, order: [...y.order, ...x.order] };
                },
            };
        }
        const [other, empty] = form === "optional" ? ["null", "null"] : ["int32", "7"];
        return {
            text: `${inside.text} | ${other}`,
            value: () => (this.below(4) === 0 ? { text: empty, order: [] } : inside.value()),
        };
    }

    leaf(name) {
        return {
            text: name,
            value: () => {
                const row = { id: (this.count += 1), bad: this.below(3) !== 0 };
                return { text: `new ${name}(${row.id}, ${row.bad})`, order: [row] };
            },
        };
    }

    // A class with two fields, and perhaps with a cleanup method that runs before they are released.
    owner(depth, hooked) {
        const [first, second] = [this.type(depth - 1), this.type(this.below(depth))],
            name = `Owner${this.lines.length}`;
        const own = hooked ? "id: int32, bad: boolean, " : "";
        this.lines.push(
            `class ${name} { ${hooked ? "id: int32; bad: boolean; " : ""}a: ${first.text}; b: ${second.text}; ` +
                `constructor(${own}a: owned<${first.text}>, b: owned<${second.text}>) { ${hooked ? "this.id = id; this.bad = bad; " : ""}this.a = move(a); this.b = move(b); } ` +
                (hooked
                    ? `@drop end(this: mut<${name}>): void { record(this.id); if (this.bad) { const failure = fail(this.id); } } `
                    : "") +
                "}",
        );
        return {
            text: name,
            value: () => {
                const row = { id: (this.count += hooked ? 1 : 0), bad: this.below(2) === 0 },
                    [a, b] = [first.value(), second.value()];
                const start = hooked ? `${row.id}, ${row.bad}, ` : "";
                return {
                    text: `new ${name}(${start}${a.text}, ${b.text})`,
                    order: [...(hooked ? [row] : []), ...b.order, ...a.order],
                };
            },
        };
    }

    map(type, rows) {
        const name = `map${this.lines.length}`,
            sets = rows.map(row => `result.push(${row});`).join(" ");
        this.lines.push(
            `function ${name}(): Items<${type}> { let result = new Items<${type}>(); ${sets} return move(result); }`,
        );
        return `${name}()`;
    }

    // What the function does to its input, and what is released by it and afterwards.
    operation(type) {
        const [first, second, next] = [type.value(), type.value(), type.value()],
            one = `(${type.text})[]`,
            map = `Items<${type.text}>`;
        const both = `[${first.text}, ${second.text}]`,
            all = [...second.order, ...first.order];
        const owned = ["", ""],
            given = [`, y: owned<${type.text}>`, ", move(y)", `, ${next.text}`];
        const row = (input, start, body, { now, later }, more = owned) => ({ input, start, body, now, later, more });
        return [
            () => row(one, both, "x.clear();", { now: all, later: [] }),
            () => row(one, both, "x.remove(0);", { now: first.order, later: second.order }),
            () =>
                row(one, both, "x[1] = move(y);", { now: second.order, later: [...next.order, ...first.order] }, given),
            () => row(type.text, first.text, "x = move(y);", { now: first.order, later: next.order }, given),
            () => row(map, this.map(type.text, [first.text, second.text]), "x.clear();", { now: all, later: [] }),
            () =>
                row(
                    map,
                    this.map(type.text, [first.text, second.text]),
                    "x.set(0, move(y));",
                    { now: first.order, later: releaseOrder([next, second]).flatMap(row => row.order) },
                    given,
                ),
            () => row(type.text, first.text, "const n = 1;", { now: first.order, later: [] }, null),
        ][this.below(7)]();
    }
}

// The text, whose function `run` gives `expected`: the errors that arrive, and a number for the order of all releases.
function released(seed, fixture) {
    const programs = new Programs(seed),
        { input, start, body, now, later, more } = programs.operation(programs.type(1 + programs.below(3)));
    const passed = more === null ? "owned" : "mut",
        [parameter, forward, argument = ""] = more ?? ["", ""];
    const owner = programs.leaf("Hook").value(),
        further = programs.below(2) === 0;
    const lines = [
        `function change(x: ${passed}<${input}>${parameter}): void { ${body} }`,
        `function over(x: ${passed}<${input}>${parameter}): void { change(${more === null ? "move(x)" : "x"}${forward}); }`,
    ];
    const call = `${further ? "over" : "change"}(${more === null ? "move(value)" : "value"}${argument});`;
    const run = `export function run(): string {
    let text = "";
    try {
        let value: ${input} = ${start};
        try { const owner = ${owner.text}; ${call} } catch (e) { text = \`\${text}\${e.message};\`; }
        record(0);
    } catch (e) { text = \`\${text}\${e.message};\`; }
    return \`\${text}\${trace()}\`;
}`;
    const inner = [...now, ...owner.order],
        errors = [error(inner), error(later)]
            .filter(id => id !== null)
            .map(id => `${id};`)
            .join("");
    return {
        text: [base(fixture), ...programs.lines, ...lines, run].join("\n"),
        expected: errors + hash([...inner, { id: 0 }, ...later]),
        several: [inner, later].some(order => order.filter(row => row.bad).length > 1),
    };
}

export async function compareReleases(compiler, size, options, fixture = sequences) {
    let several = 0;
    function* programs() {
        for (let seed = 1; seed <= size; seed += 1) {
            const { text, expected, several: more } = released(seed, fixture);
            if (more) {
                several += 1;
            }
            yield {
                name: "nested " + seed,
                source: text,
                ...fixture.modules,
                boundary: true,
                calls: [{ call: "run", gives: expected }],
            };
        }
    }
    const { counts } = await runSet(compiler, programs(), options);
    if (size >= 80) {
        assert.ok(several > 50, `${several} programs with several errors`);
    }
    return { first: 1, last: size, several, ...counts };
}
