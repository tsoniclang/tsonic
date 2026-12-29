import { releaseOrder } from "../../support/owners.mjs";
import assert from "node:assert/strict";
import { random } from "./random.mjs";
import { base, error, hash, sequences } from "./releases.mjs";
import { runSet } from "./run.mjs";

// Each way in which a value of a class can own another one: the type of a field, and the text that puts nodes into it.
const ways = {
    next: { type: "Node | null", rows: 1, make: ([row]) => row ?? "null" },
    other: { type: "Node | int32 | null", rows: 1, make: ([row]) => row ?? "7" },
    list: { type: "Node[]", rows: 3, make: rows => `[${rows.join(", ")}]` },
    pair: { type: "(Node | null)[2]", rows: 2, make: ([first = "null", second = "null"]) => `[${first}, ${second}]` },
    map: { type: "Items<Node>", rows: 2, make: rows => `map${rows.length}(${rows.join(", ")})` },
    shared: {
        type: "Owner<Node> | null",
        rows: 1,
        make: ([row]) => (row === undefined ? "null" : `new Owner<Node>(${row})`),
    },
    cell: {
        type: "Owner<Owner<Node | null>>",
        rows: 1,
        make: ([row = "null"]) => `new Owner<Owner<Node | null>>(new Owner<Node | null>(${row}))`,
    },
    view: { type: "Named | null", rows: 1, make: ([row]) => row ?? "null" },
    call: { type: "(() => int32) | null", rows: 1, make: ([row]) => (row === undefined ? "null" : `closure(${row})`) },
};

const typeOf = name => ways[name]?.type ?? { hook: "Hook", wait: "Wait | null" }[name];

// A class with these fields. One of them is \`hook\`, which notes the number of the node and can fail.
function program(fixture, fields, body) {
    const rows = fields.map(name => [name, typeOf(name)]);
    return `${base(fixture)}
interface Named { count(): int32; }
@reference class Node implements Named {
    ${rows.map(([name, type]) => `${name}: ${type};`).join(" ")}
    constructor(${rows.map(([name, type]) => `${name}: owned<${type}>`).join(", ")}) { ${fields.map(name => `this.${name} = move(${name});`).join(" ")} }
    count(): int32 { return this.hook.id; }
}
function closure(node: owned<Node>): () => int32 { return move(() => { const own: borrow<Node> = node; return own.hook.id; }); }
function map0(): Items<Node> { return new Items<Node>(); }
function map1(a: owned<Node>): Items<Node> { let result = new Items<Node>(); result.push(move(a)); return move(result); }
function map2(a: owned<Node>, b: owned<Node>): Items<Node> { let result = map1(move(a)); result.push(move(b)); return move(result); }
${body}`;
}
const caught = make => `let text = "";
    try { ${make} } catch (e) { text = e.message; }
    return \`\${text} \${trace()}\`;`;
const expected = order => `${error(order) ?? ""} ${hash(order)}`;

// The fields are released from the last to the first. So the hook runs before the rest of the chain, or after it.
export const chains = Object.entries(ways).flatMap(([name, { type }]) =>
    [true, false].map(outside => ({
        name,
        outside,
        title: `a long chain through ${type} is released in order, from the ${outside ? "outside" : "inside"}, and the last of two errors arrives`,
    })),
);

function chain({ name, outside, title }, fixture, links) {
    const fields = outside ? [name, "hook"] : ["hook", name],
        { make } = ways[name];
    const count = links ?? (name === "next" ? 1_000_000 : 200_000),
        places = [count / 2, count / 4];
    const node = (id, bad, inside) =>
        `new Node(${fields.map(field => (field === "hook" ? `new Hook(${id}, ${bad})` : make(inside))).join(", ")})`;
    const source = program(
        fixture,
        fields,
        `
function build(bad: boolean): void {
    let node = ${node(1, false, [])};
    for (let id = 2; id <= ${count}; id += 1) node = ${node("id", `bad && (id === ${places[0]} || id === ${places[1]})`, ["move(node)"])};
}
function released(bad: boolean): string { ${caught("build(bad);")} }
export function run(): string { return \`\${released(false)};\${released(true)}\`; }`,
    );
    const order = Array.from({ length: count }, (_, at) => ({ id: at + 1, bad: places.includes(at + 1) }));
    if (fields[1] === "hook") {
        order.reverse();
    }
    const gives = `${expected(order.map(row => ({ ...row, bad: false })))};${expected(order)}`;
    return { name: title, source, ...fixture.modules, boundary: true, calls: [{ call: "run", gives }] };
}

// An interpreter of the emitted program can ask for fewer links: a multiple of four.
export async function compareChains(compiler, selected, options, fixture = sequences, links = null) {
    assert.ok(links === null || (links > 0 && links % 4 === 0));
    function* programs() {
        for (const item of selected) {
            yield chain(item, fixture, links);
        }
    }
    const { counts } = await runSet(compiler, programs(), options);
    return counts;
}

// A tree with nodes in random fields, and in what order it is released.
function tree(r, fields, depth, ids) {
    const order = [],
        texts = [];
    for (const name of fields) {
        if (name === "wait" || name === "hook") {
            const row = { id: (ids.next += 1), bad: r.chance(20) },
                there = name === "hook" || r.chance(40);
            texts.push(there ? `new ${name === "hook" ? "Hook" : "Wait"}(${row.id}, ${row.bad})` : "null");
            order.unshift(...(there ? [row] : []));
            continue;
        }
        const inside = Array.from({ length: depth === 0 ? 0 : r.below(ways[name].rows + 1) }, () =>
            tree(r, fields, depth - 1, ids),
        );
        texts.push(ways[name].make(inside.map(one => one.text)));
        order.unshift(...releaseOrder(inside).flatMap(one => one.order));
    }
    return { text: `new Node(${texts.join(", ")})`, order };
}

export async function compareTrees(compiler, size, options, fixture = sequences) {
    let several = 0;
    const cases = [];
    for (let seed = 1; seed <= size; seed += 1) {
        const r = random(seed),
            mixed = list =>
                list
                    .map(name => [r.below(1000), name])
                    .sort(([a], [b]) => a - b)
                    .map(([, name]) => name);
        const fields = mixed(["hook", "wait", ...mixed(Object.keys(ways)).slice(0, 4)]),
            rows = [];
        while (rows.length < 6) {
            const one = tree(r, fields, 2, { next: 0 });
            if (one.order.length < 60) {
                rows.push(one);
            }
        }
        several += rows.filter(({ order }) => order.filter(row => row.bad).length > 1).length;
        const text = program(
            fixture,
            fields,
            rows.map((row, at) => `function run${at}(): string { ${caught(`const node = ${row.text};`)} }`).join("\n") +
                `\nexport function run(): string { return \`${rows.map((_, at) => `\${run${at}()}`).join(";")}\`; }`,
        );
        const gives = rows.map(row => expected(row.order)).join(";");
        cases.push({
            name: "tree " + seed,
            source: text,
            ...fixture.modules,
            boundary: true,
            calls: [{ call: "run", gives }],
        });
    }
    if (size >= 24) {
        assert.ok(several > 40, `${several} values with several errors`);
    }
    const { counts } = await runSet(compiler, cases, options);
    return { first: 1, last: size, several, ...counts };
}
