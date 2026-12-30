// The generated modules of the project with all accepted examples. No statement here depends on a target.
import { write } from "./tree.mjs";

const wrong = ({ name }, i) => `throw new Error("The result of call ${i + 1}, ${name}, is not the one on the page");`;

function different(value, { text, number }) {
    if (text === "null") {
        return `${value} !== null`;
    }
    const absent = `${value} === null || `;
    if (Number.isNaN(number)) {
        return absent + `${value} === ${value}`;
    }
    // Equality alone cannot distinguish the two floating zeros.
    const zero = number === 0 ? ` || \`\${${value}}\` !== "${Object.is(number, -0) ? "-0" : "0"}"` : "";
    return `${absent}${value} !== ${text}${zero}`;
}

function callLines(call, i, name) {
    const invoke = `${call.wait ? "await " : ""}${name}(${call.inputs.join(", ")})`;
    if (call.throws !== undefined) {
        return [
            `let message${i}: string | null = null;`,
            "try {",
            `    ${invoke};`,
            "} catch (error) {",
            `    message${i} = error.message;`,
            "}",
            `if (message${i} === null || message${i} !== ${JSON.stringify(call.throws)}) {`,
            `    ${wrong(call, i)}`,
            "}",
        ];
    }
    if (call.gives.items === undefined) {
        const result = `value${i}`;
        const test = different(result, call.gives);
        return [`const ${result} = ${invoke};`, `if (${test}) {`, `    ${wrong(call, i)}`, "}"];
    }
    const { items } = call.gives;
    const count = `count${i}`;
    return [
        `let ${count}: uint32 = 0;`,
        `for (const item of ${invoke}) {`,
        ...items.flatMap((item, n) => [
            `    if (${count} === ${n} && (${different("item", item)})) {`,
            `        ${wrong(call, i)}`,
            "    }",
        ]),
        `    ${count} += 1;`,
        "}",
        `if (${count} !== ${items.length}) {`,
        `    ${wrong(call, i)}`,
        "}",
    ];
}

const header = (name, input, waits) =>
    `${waits ? "async " : ""}function ${name}(${input}): ${waits ? "Task<void>" : "void"} {`;

// An application of the page has its own `main`, which may be asynchronous.
const mainWaits = ({ sources, file }) => /^export async function main\b/m.test(sources.get(file).code);
const startsMain = ({ expects }) => expects.kind === "prints" || expects.entry;

function exampleLines(example) {
    const { number, folder, file, expects } = example;
    const from = `from "../${folder}/${file.slice(4)}";`;
    const row = { imports: [], lines: [], waits: false, runs: true };
    if (startsMain(example)) {
        row.imports.push(`import { main as main${number} } ${from}`);
        row.waits = mainWaits(example);
        row.lines.push(`${row.waits ? "await " : ""}main${number}();`);
    } else if (expects.kind === "call") {
        const names = new Map([...new Set(expects.calls.map(call => call.name))].map((name, i) => [name, i]));
        const alias = name => `given${number}_${names.get(name)}`;
        row.imports.push(`import { ${[...names.keys()].map(name => `${name} as ${alias(name)}`).join(", ")} } ${from}`);
        row.lines.push(...expects.calls.flatMap((call, i) => callLines(call, i, alias(call.name))));
        row.waits = expects.calls.some(call => call.wait);
    } else {
        // Importing the module is enough to check and compile it.
        row.imports.push(`import * as example${number} ${from}`);
        row.runs = false;
    }
    return row;
}

// One module for each page. Gives the text, and the example of each of its lines.
function pageModule(examples) {
    const rows = examples.map(example => ({ example, ...exampleLines(example) }));
    const waits = rows.some(row => row.waits);
    const lines = [],
        owners = [];
    const add = (example, ...texts) => {
        for (const text of texts) {
            lines.push(text);
            owners.push(example);
        }
    };
    for (const { example, imports } of rows) {
        add(example, ...imports);
    }
    for (const row of rows.filter(row => row.runs)) {
        const { number, page, line } = row.example;
        add(null, "", `// ${page}:${line}`);
        add(row.example, header("check" + number, "", row.waits), ...row.lines.map(text => "    " + text), "}");
    }
    add(null, "", "export " + header("run", "number: uint32", waits));
    for (const { example, waits } of rows.filter(row => row.runs)) {
        const { number } = example;
        add(example, `    if (number === ${number}) {`, `        ${waits ? "await " : ""}check${number}();`, "    }");
    }
    add(null, "}");
    return { text: lines.join("\n") + "\n", owners, waits };
}

// The arguments are the numbers of the examples to run. The lines with @ keep the output of two examples apart.
function mainModule(pages) {
    const waits = pages.some(page => page.waits);
    const steps = pages.map(
        ({ last, waits }, i) => `if (number <= ${last}) {
                ${waits ? "await " : ""}page${i}(number);
            }`,
    );
    return `import { argv } from "node:process";
import { console } from "js:console";
${pages.map(({ name }, i) => `import { run as page${i} } from "./callers/${name}.ts";`).join("\n")}

export ${header("main", "", waits)}
    const words = argv();
    for (let i: uint32 = 2; i < words.len(); i += 1) {
        const number = parseUint32(words[i]) ?? 0;
        console.log(\`@example \${number}\`);
        try {
            ${steps.join(" else ")}
        } catch (error) {
            console.log(\`@failed \${error.message}\`);
        }
    }
}
`;
}

// Writes the callers. The result finds the example of a line of a generated module.
export function writeCallers(project, examples) {
    const pages = [];
    for (const [page, rows] of Map.groupBy(examples, example => example.page)) {
        const name = page.replace(/\.md$/, "").replace(/\W+/g, "_");
        const { text, owners, waits } = pageModule(rows);
        write(project, `src/callers/${name}.ts`, text);
        pages.push({ name, waits, owners, last: rows.at(-1).number });
    }
    write(project, "src/main.ts", mainModule(pages));
    return (path, row) => {
        const page = pages.find(({ name }) => path === `src/callers/${name}.ts`);
        return page?.owners[row - 1] ?? null;
    };
}

// Examples that only have to compile are not started.
export const isStarted = ({ expects }) => expects.kind === "call" || expects.kind === "prints";
