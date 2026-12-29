import { runSet } from "./run.mjs";

// The two constants of each type have distinguishable observations even after a call and suspension.
const values = [
    ["number", "int32", "1", "7", "v"],
    [
        "text",
        "string",
        '"one"',
        '"the other text is long enough to need storage"',
        'v === "one" ? 1 : v === "the other text is long enough to need storage" ? 7 : 0',
    ],
    [
        "record",
        "Point",
        "new Point(1)",
        "new Point(7)",
        "v.n",
        "class Point implements Copy { readonly n: int32; constructor(n: int32) { this.n = n; } }",
    ],
    ["list", "int32[]", "[0, 1]", "[0, 7]", "v[1]"],
    ["union", "int32 | null", "1", "null", "v ?? 7"],
    [
        "function",
        "() => int32",
        "one",
        "seven",
        "v()",
        "function one(): int32 { return 1; } function seven(): int32 { return 7; }",
    ],
    ["slice", "Slice<int32>", "[0, 1]", "[0, 7]", "v[0]"],
];

function choices([name, type, first, second, read, declarations = ""]) {
    // A module can keep the backing list of a slice. A function name is a value and cannot itself be lent.
    const slice = name === "slice";
    const callable = name === "function";
    const value = callable ? type : `borrow<${type}>`;
    const storage = slice ? "int32[]" : type;
    const left = callable ? first : slice ? "first.slice(1)" : "first";
    const right = callable ? second : slice ? "second.slice(1)" : "second";
    const routes = [
        ["conditional", `return flag ? ${left} : ${right};`],
        ["branch", `switch (tag) { case null: return ${right}; case is<int32>: return ${left}; }`],
        [
            "block",
            `if (flag) { const part: ${value} = ${left}; return ${callable ? "move(part)" : "part"}; } return ${right};`,
        ],
    ];
    if (!slice && !callable && name !== "union") {
        routes.push(["missing", `const p: borrow<(${type}) | null> = flag ? ${left} : null; return p ?? ${right};`]);
    }
    if (name === "record") {
        declarations += `
class Box implements Copy { readonly point: Point; constructor(point: Point) { this.point = point; } }
const box = new Box(new Point(1));`;
        routes.push([
            "projection",
            "const p: borrow<Box | null> = flag ? box : null; return p === null ? second : p.point;",
        ]);
    }
    const lines = routes.map(
        ([route, body]) => `function ${route}(flag: boolean, tag: int32 | null): ${value} { ${body} }`,
    );
    // A literal in the caller needs local storage even when both module texts escape.
    const local = name === "text";
    if (local) {
        lines.push(
            'function direct(v: string | null): int32 { const s = v ?? "local"; return s === "one" ? 1 : s === "local" ? 7 : 0; }',
        );
    }
    const source = `import { later } from "./turn";
${declarations}
${
    callable
        ? ""
        : `const first: ${storage} = ${first};
const second: ${storage} = ${second};`
}
function observe(v: ${type}): int32 { return ${read}; }
${lines.join("\n")}
export async function run(): Task<int32> {
    let result: int32 = 0;
    const flags = [true, false, true];
    for (const flag of flags) {
        const tag: int32 | null = flag ? 0 : null;
        ${local ? "const candidate: string | null = flag ? first : null;" : ""}
        ${routes.map(([route]) => `const r_${route}: ${value} = ${route}(flag, tag);`).join("\n        ")}
        result *= 100;
        ${local ? "result += direct(candidate);" : ""}
        ${routes.map(([route]) => `result += observe(r_${route});`).join("\n        ")}
    }
    const before: ${value} = ${left};
    const other: ${value} = ${right};
    await later();
    return result * 100 + observe(before) * 10 + observe(other);
}`;
    // Each loop iteration appends a two-digit subtotal. The last two digits are read after the wait.
    const count = routes.length + (local ? 1 : 0);
    const subtotal = [1, 7, 1].reduce((total, item) => total * 100 + item * count, 0);
    return { name, source, turn: true, calls: [{ call: "run", gives: subtotal * 100 + 17 }] };
}

export async function compareConstants(compiler, options) {
    return (await runSet(compiler, values.map(choices), options)).counts;
}
