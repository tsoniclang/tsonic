// One program per target. Each event identifies both the side and the
// operation. The oracle uses only the source order, never the selected body.
import { runSet } from "./run.mjs";

const declarations = `import { record, notes } from "./boundary";
function step(id: int32, stop: int32): int32 {
    record(id);
    if (id === stop) throw new Error("step");
    return id < 20 ? 1 : 2;
}
class Kinds {
    value: int32;
    constructor(n: int32) { this.value = n; }
    shape(id: int32, stop: int32): int32 { return step(id, stop); }
}
class Work {
    kinds: Kinds;
    values: int32[];
    constructor(n: int32) { this.kinds = new Kinds(n); this.values = [0, n, n]; }
    read(id: int32, stop: int32): int32 { return step(id, stop); }
}
class Formation {
    first: Work;
    second: Work;
    constructor() { this.first = new Work(1); this.second = new Work(2); }
    work(id: int32, stop: int32): borrow<Work, this> {
        if (step(id, stop) === 1) return this.first;
        return this.second;
    }
}
function pair(a: int32, b: int32): int32 { return a * 10 + b; }
type Pair = { first: int32; second: int32 };
`;

function operands(side) {
    const base = side * 10,
        first = base + 1,
        last = base + 2,
        alternate = base + 3;
    const receiver = `work(${first}, stop)`;
    const nested = `${receiver}.kinds.shape(${last}, stop)`;
    const fallback = `step(${alternate}, stop)`;
    return [
        ["call", `step(${first}, stop)`, [first]],
        ["method", `f.${receiver}.read(${last}, stop)`, [first, last]],
        ["nested", `f.${nested}`, [first, last]],
        ["index", `f.${receiver}.values[uint32(step(${last}, stop))]`, [first, last]],
        ["field", `f.${receiver}.kinds.value`, [first]],
        [
            "choice",
            `(step(${base}, stop) === side${side} * ${side} ? f.${nested} : ${fallback})`,
            [base, first, last],
            [base, alternate],
        ],
        // Optional chains are written with an explicit null test in Tsonic.
        ["guard", `(maybe${side} !== null ? maybe${side}.${nested} : ${fallback})`, [first, last], [alternate]],
    ];
}

const contexts = [
    [(a, b) => `return ${a} + ${b};`, 3],
    [(a, b) => `return ${a} !== ${b} ? 1 : 0;`, 1],
    [(a, b) => `return pair(${a}, ${b});`, 12],
    [(a, b) => `const items: int32[] = [${a}, ${b}]; return pair(items[0], items[1]);`, 12],
    [(a, b) => `const item: Pair = { first: ${a}, second: ${b} }; return pair(item.first, item.second);`, 12],
    [(a, b) => `const text = \`\${${a}} \${${b}}\`; return text === "1 2" ? 1 : 0;`, 1],
    [(a, b) => `let items: int32[] = [0, 0]; items[uint32(${a})] = ${b}; return items[1];`, 2],
];

function program() {
    const functions = [],
        routes = [],
        calls = [];
    for (const [left, a, yes, no] of operands(1)) {
        for (const [right, b, present, absent] of operands(2)) {
            const index = functions.length;
            const name = `use_${left}_${right}`;
            const body = contexts.map(([write], i) => `if (kind === ${i}) { ${write(a, b)} }`).join("\n");
            functions.push(`function ${name}(f: Formation, kind: int32, side1: int32, side2: int32, stop: int32): int32 {
                ${left === "guard" ? "const maybe1: Formation | null = side1 === 1 ? new Formation() : null;" : ""}
                ${right === "guard" ? "const maybe2: Formation | null = side2 === 1 ? new Formation() : null;" : ""}
                ${body}
                throw new Error("unknown kind");
            }`);
            routes.push(`if (index === ${index}) return ${name}(f, kind, side1, side2, stop);`);
            for (const [kind, [, value]] of contexts.entries()) {
                for (const [one, first] of [
                    [1, yes],
                    [0, no],
                ]) {
                    for (const [two, second] of [
                        [1, present],
                        [0, absent],
                    ]) {
                        if (!first || !second) {
                            continue;
                        }
                        const trace = [...first, ...second];
                        const args = [index, kind, one, two];
                        calls.push({ call: "run", with: [...args, 0], gives: [...trace, 100 + value] });
                        for (const [at, stop] of trace.entries()) {
                            calls.push({ call: "run", with: [...args, stop], gives: [...trace.slice(0, at + 1), 99] });
                        }
                    }
                }
            }
        }
    }
    const params = "index: int32, kind: int32, side1: int32, side2: int32, stop: int32";
    const source = `${declarations}
${functions.join("\n")}
function work(${params}): int32 {
    const f = new Formation();
    ${routes.join("\n")}
    throw new Error("unknown pair");
}
export function run(${params}): int32[] {
    try {
        const value = work(index, kind, side1, side2, stop);
        record(100 + value);
    } catch (error) {
        if (error.message !== "step") throw new Error("unexpected failure");
        record(99);
    }
    return notes();
}`;
    return { name: "strict operand order", source, boundary: true, calls };
}

export async function compareOperandOrder(compiler, options) {
    const { counts } = await runSet(compiler, [program()], options);
    return counts;
}
