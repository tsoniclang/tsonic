// Functions with a type parameter whose bound is a union of numeric types, and next to each one the same function with every type of
// the bound written into it. The table below says from the rules which types have an operation. It does not ask the compiler.
export const types = [
    "int8",
    "int16",
    "int32",
    "int64",
    "uint8",
    "uint16",
    "uint32",
    "uint64",
    "float16",
    "bfloat16",
    "float32",
    "float64",
];
const float = type => type.includes("float");
const signed = type => type.startsWith("int");
const width = type => Number(type.replace(/\D/g, ""));
const whole = type => !float(type);
const always = () => true;

// The largest numbers that round to a finite one.
const most = {
    float16: 65520,
    bfloat16: 2 ** 128 - 2 ** 119,
    float32: 3.4028235677973366e38,
    float64: Number.MAX_VALUE,
};
export function has(type, text) {
    const written = !/[.e]/.test(text);
    if (float(type)) {
        return Math.abs(Number(text)) < most[type] || text === "0";
    }
    if (!written) {
        return false;
    }
    const value = text.startsWith("-") ? -BigInt(text.slice(1)) : BigInt(text),
        bits = BigInt(width(type));
    return signed(type)
        ? value >= -(1n << (bits - 1n)) && value < 1n << (bits - 1n)
        : value >= 0n && value < 1n << bits;
}

const numbers = [
    "0",
    "-0",
    "1",
    "-1",
    "2",
    "7",
    "127",
    "128",
    "-128",
    "-129",
    "255",
    "256",
    "32767",
    "32768",
    "-32768",
    "-32769",
    "65535",
    "65536",
    "2147483647",
    "2147483648",
    "-2147483648",
    "-2147483649",
    "4294967295",
    "4294967296",
    "9007199254740993",
    "9223372036854775807",
    "9223372036854775808",
    "-9223372036854775808",
    "-9223372036854775809",
    "18446744073709551615",
    "18446744073709551616",
    "0.0",
    "1.0",
    "-2.5",
    "0.1",
    "1e3",
    "1e39",
];
const counts = [0, 1, 7, 8, 15, 16, 31, 32, 63, 64];

// `gives` is the type of the result, `fits` says whether a type has the operation, and `code` is the finding if it does not.
function operations() {
    const rows = [];
    const add = (name, body, fits, code, gives = "T") => rows.push({ name, body, fits, code, gives });
    for (const op of ["+", "-", "*", "/", "%"]) {
        add(`x ${op} y`, `return x ${op} y;`, always);
        add(`x ${op}= y`, `let z = x; z ${op}= y; return z;`, always);
        for (const text of numbers) {
            add(`x ${op} ${text}`, `return x ${op} ${text};`, type => has(type, text), "NUM01");
            if (op === "-" || op === "/") {
                add(`${text} ${op} x`, `return ${text} ${op} x;`, type => has(type, text), "NUM01");
            }
        }
    }
    for (const op of ["&", "|", "^"]) {
        add(`x ${op} y`, `return x ${op} y;`, whole, "BODY03");
        add(`x ${op}= y`, `let z = x; z ${op}= y; return z;`, whole, "BODY03");
        add(`x ${op} 1`, `return x ${op} 1;`, whole, "BODY03");
    }
    for (const op of ["<<", ">>"]) {
        add(`x ${op} n`, `return x ${op} n;`, whole, "BODY03");
        add(`x ${op}= n`, `let z = x; z ${op}= n; return z;`, whole, "BODY03");
        for (const count of counts) {
            const fits = type => whole(type) && count < width(type),
                code = type => (whole(type) ? "NUM04" : "BODY03");
            add(`x ${op} ${count}`, `return x ${op} ${count};`, fits, code);
            add(`x ${op}= ${count}`, `let z = x; z ${op}= ${count}; return z;`, fits, code);
        }
    }
    add("-x", "return -x;", always);
    add("+x", "return +x;", always);
    add("~x", "return ~x;", whole, "BODY03");
    for (const op of ["<", "<=", ">", ">=", "===", "!=="]) {
        add(`x ${op} y`, `return x ${op} y;`, always, null, "boolean");
        for (const text of numbers) {
            add(`x ${op} ${text}`, `return x ${op} ${text};`, type => has(type, text), "NUM01", "boolean");
            if (op === "<" || op === "===") {
                add(`${text} ${op} x`, `return ${text} ${op} x;`, type => has(type, text), "NUM01", "boolean");
            }
        }
    }
    for (const to of types) {
        add(`${to}(x)`, `return ${to}(x);`, always, null, to);
    }
    for (const text of numbers) {
        const fits = type => has(type, text);
        add(`return ${text}`, `return ${text};`, fits, "NUM01");
        add(`const ${text}`, `const z: T = ${text}; return x + z;`, fits, "NUM01");
        add(`${text} or null`, `const z: T | null = n > 5 ? null : ${text}; return z ?? x;`, fits, "NUM01");
        add(`argument ${text}`, `return second(x, ${text});`, fits, "CALL03");
    }
    return rows;
}
const table = operations();

const numbersImport = 'import { bfloat16 } from "lang:numbers";\n';
const helper = numbersImport + "function second<S extends " + types.join(" | ") + ">(x: S, y: S): S { return y; }\n";
const written = (text, type) => text.replace(/\bT\b/g, type);
const generic = (row, name, members) =>
    `function ${name}<T extends ${members.join(" | ")}>(x: T, y: T, n: uint32): ${row.gives} { ${row.body} }`;
const closed = (row, name, type) =>
    written(`function ${name}(x: T, y: T, n: uint32): ${row.gives} { ${row.body} }`, type);
const codeOf = (row, type) => (typeof row.code === "function" ? row.code(type) : row.code);

export const pairs = types.flatMap((first, i) => types.slice(i + 1).map(second => [first, second]));

// Every operation with every pair: the generic function, both written ones, and what the rules say about them.
export function* programs() {
    for (const members of pairs) {
        for (const row of table) {
            const missing = members.filter(type => !row.fits(type)),
                codes = members.map(type => (row.fits(type) ? null : codeOf(row, type)));
            yield {
                name: `${row.name} with ${members.join(" | ")}`,
                generic: helper + generic(row, "f", members),
                closed: members.map(type => helper + closed(row, "f", type)),
                // An operator is chosen before anything is asked about its operands.
                codes,
                code: missing.length === 0 ? null : codes.includes("BODY03") ? "BODY03" : codeOf(row, missing[0]),
            };
        }
    }
}

// Some values of each type, as text.
const values = type =>
    float(type)
        ? ["0.0", "-0.0", "1.5", "-2.5", "100.0", type === "float16" ? "65504.0" : "1e30", "0.1"]
        : [
              "0",
              "1",
              "2",
              "7",
              "100",
              String(signed(type) ? (1n << BigInt(width(type) - 1)) - 1n : (1n << BigInt(width(type))) - 1n),
              ...(signed(type) ? ["-1", "-3", String(-(1n << BigInt(width(type) - 1)))] : []),
          ];
// A number as text that also shows the sign of a zero.
const show =
    types
        .map(type => `function show(x: ${type}): string { return \`\${x}${float(type) ? "/${1.0 / x}" : ""}\`; }`)
        .join("\n") + "\nfunction show(x: boolean): string { return `${x}`; }\n";

// Counts the calls of both forms that differ, for each value and each type of the bound. `run` gives them and the number of calls.
export function runs(members) {
    const lines = [helper + show],
        calls = [];
    table
        .filter(row => members.every(row.fits))
        .forEach((row, i) => {
            lines.push(generic(row, `g${i}`, members));
            for (const type of members) {
                lines.push(closed(row, `w${i}_${type}`, type));
                const one = name => `try { ${name} = show(NAME(x, y, n)); } catch { ${name} = "error"; }`;
                lines.push(`function t${i}_${type}(xs: Slice<${type}>): string { let out = ""; let n: uint32 = 0; for (const x of xs) { for (const y of xs) { let a = ""; let b = "";
                ${one("a").replace("NAME", `g${i}`)} ${one("b").replace("NAME", `w${i}_${type}`)}
                if (a !== b) out += \`[${row.name} ${type}: \${a} and \${b}]\`; n = (n * 5 + 1) % 67; } } return out; }`);
                calls.push(`    out += t${i}_${type}(${type}s);`);
            }
        });
    const given = members.map(type => `    const ${type}s: ${type}[] = [${values(type).join(", ")}];`);
    return {
        source: `${lines.join("\n")}\nexport function run(): string {\n    let out = "";\n${given.join("\n")}\n${calls.join("\n")}\n    return out;\n}\n`,
        count: calls.length,
    };
}

// Random functions with loops, conditions, tests of the type and calls of each other. The same choices are made for each form.
function chooser(seed) {
    let state = (seed * 2654435761) >>> 0 || 1;
    return most => {
        state ^= state << 13;
        state >>>= 0;
        state ^= state >>> 17;
        state ^= state << 5;
        state >>>= 0;
        return state % most;
    };
}

function randomFunctions(members, bodies) {
    const lines = [numbersImport + show];
    const inner = (text, suffix) => text.replace(/\bf([01])\(/g, `f$1${suffix}(`);
    bodies.forEach((body, i) => {
        lines.push(`function f${i}<T extends ${members.join(" | ")}>(x: T, y: T, n: uint32): T { ${body} }`);
        for (const type of members) {
            lines.push(
                written(
                    `function f${i}_${type}(x: T, y: T, n: uint32): T { ${inner(settled(body, type), "_" + type)} }`,
                    type,
                ),
            );
        }
    });
    const calls = [];
    for (const type of members) {
        const one = (name, called) => `try { ${name} = show(${called}(x, y, 3)); } catch { ${name} = "error"; }`;
        for (const i of [0, 1]) {
            lines.push(`function t${i}_${type}(xs: Slice<${type}>): string { let out = ""; for (const x of xs) { for (const y of xs) { let a = ""; let b = ""; ${one("a", `f${i}`)} ${one("b", `f${i}_${type}`)}
                if (a !== b) out += \`[f${i} ${type}: \${a} and \${b}]\`; } } return out; }`);
            calls.push(`    out += t${i}_${type}(${type}s);`);
        }
    }
    const given = members.map(type => `    const ${type}s: ${type}[] = [${values(type).slice(0, 7).join(", ")}];`);
    return { lines, calls, given };
}

export function random(seed) {
    const next = chooser(seed),
        pick = list => list[next(list.length)];
    const members = types.filter(() => next(10) < 3);
    while (members.length < 2) {
        const type = pick(types);
        if (!members.includes(type)) {
            members.push(type);
        }
    }
    members.sort((a, b) => types.indexOf(a) - types.indexOf(b));
    const integers = members.every(whole),
        least = Math.min(...members.filter(whole).map(width), 64),
        small = numbers.filter(text => members.every(type => has(type, text)));
    const place = () => pick(["x", "y", "z", "sum"]);
    const bare = text => (/^-?[\d.e]+$/.test(text) ? place() : text);
    const number = depth => {
        const kind = depth === 0 ? next(3) : next(11);
        if (kind < 2) {
            return place();
        }
        if (kind === 2) {
            return pick(small.length === 0 ? ["x"] : small);
        }
        if (kind < 7) {
            return `(${place()} ${pick(["+", "-", "*", "/", "%"])} ${number(depth - 1)})`;
        }
        if (kind === 7) {
            return integers ? `(${bare(number(depth - 1))} ${pick(["&", "|", "^"])} ${place()})` : `(-${place()})`;
        }
        if (kind === 8) {
            return integers ? `(${place()} ${pick(["<<", ">>"])} ${next(3) === 0 ? "n" : next(least)})` : place();
        }
        // A bare number in a condition has the type that it has without a place.
        if (kind === 9) {
            return `(${test(depth - 1)} ? ${place()} : ${bare(number(depth - 1))})`;
        }
        return `f${next(2)}(${place()}, ${place()}, n / 2)`;
    };
    const test = depth => {
        const kind = next(5);
        if (kind === 0) {
            return `is<${pick([...members, "T"])}>(${place()})`;
        }
        if (kind === 1) {
            return `${pick(types)}(${place()}) ${pick(["<", "===", ">="])} ${1 + next(9)}`;
        }
        if (kind === 2 && depth > 0) {
            return `(${test(depth - 1)} ${pick(["&&", "||"])} ${test(depth - 1)})`;
        }
        return `${place()} ${pick(["<", "<=", ">", ">=", "===", "!=="])} ${number(Math.max(depth, 0))}`;
    };
    const statement = depth => {
        const kind = depth === 0 ? next(3) : next(8);
        if (kind === 0) {
            return `z = ${number(2)};`;
        }
        if (kind === 1) {
            return `sum ${pick(["+", "-", "*"])}= ${pick(small.length === 0 ? ["x"] : ["x", "y", ...small])};`;
        }
        if (kind === 2) {
            return `sum = ${number(2)};`;
        }
        if (kind === 3) {
            return `if (${test(1)}) { ${block(depth - 1)} } else { ${block(depth - 1)} }`;
        }
        if (kind === 4) {
            return `for (let i${depth}: uint32 = 0; i${depth} < ${1 + next(3)}; i${depth} += 1) { ${block(depth - 1)} }`;
        }
        if (kind === 5) {
            return `try { ${block(depth - 1)} } catch { ${statement(0)} }`;
        }
        if (kind === 6) {
            return `switch (${pick(["x", "y"])}) { ${cases(depth - 1)} }`;
        }
        return `{ const held: T | null = ${test(0)} ? null : ${number(1)}; sum = held ?? ${number(0)}; }`;
    };
    // The cases take each type once, in any order, and `default` stands for those that are left.
    const cases = depth => {
        const left = [...members],
            rows = [];
        while (left.length > 0 && !(rows.length > 0 && next(3) === 0)) {
            rows.push(`case is<${left.splice(next(left.length), 1)[0]}>: ${block(depth)}`);
        }
        if (left.length > 0) {
            rows.push(`default: ${block(depth)}`);
        }
        return rows.join(" ");
    };
    const block = depth => Array.from({ length: 1 + next(3) }, () => statement(depth)).join(" ");
    const start = pick(small.length === 0 ? ["x"] : small);
    const bodies = [0, 1].map(
        () => `if (n === 0) return y; let z = x; let sum: T = ${start}; ${block(3)} ${block(2)} return sum;`,
    );
    const { lines, calls, given } = randomFunctions(members, bodies);
    return {
        name: `seed ${seed}: ${members.join(" | ")}`,
        source: `${lines.join("\n")}\nexport function run(): string {\n    let out = "";\n${given.join("\n")}\n${calls.join("\n")}\n    return out;\n}\n`,
    };
}

// The language refuses a case for a type that a value cannot have. So the written function has the one body that is right for its type.
function settled(body, type) {
    let text = body,
        at;
    while ((at = text.search(/switch \(/)) >= 0) {
        const open = text.indexOf("{", at),
            parts = [];
        let depth = 1,
            i = open + 1,
            from = i;
        for (; depth > 0; i += 1) {
            if (text[i] === "{") {
                depth += 1;
            }
            if (text[i] === "}") {
                depth -= 1;
            }
            if (depth === 1 && /^(case is<|default:)/.test(text.slice(i, i + 8)) && i > from) {
                parts.push(text.slice(from, i));
                from = i;
            }
        }
        parts.push(text.slice(from, i - 1));
        const own =
            parts.find(part => part.trim().startsWith(`case is<${type}>:`)) ??
            parts.find(part => part.trim().startsWith("default:"));
        text = `${text.slice(0, at)}{ ${own.slice(own.indexOf(":") + 1)} }${text.slice(i)}`;
    }
    return text.replace(/is<(\w+)>\(\w+\)/g, (_, asked) => String(asked === "T" || asked === type));
}
