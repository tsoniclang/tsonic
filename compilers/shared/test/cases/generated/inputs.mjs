import { runSet } from "./run.mjs";

export const types = `
class P implements Copy { x: int32; y: int32; constructor(x: int32) { this.x = x; this.y = 0; } }
class Box { p: P; constructor(x: int32) { this.p = new P(x); }
    add(this: mut<Box>, p: P): void { this.p.x += p.x; this.p.y += p.x; } }
function see(p: P): int32 { return p.x; }
function two(a: P, b: P): int32 { return a.x * 100 + b.x; }
function change(b: mut<P>): int32 { b.x += 1; return b.x; }
function after(a: P, b: int32): int32 { return a.x * 100 + b; }
function both(a: P, b: mut<P>): int32 { b.x = 50; return a.x; }
function fresh(b: mut<P>): P { b = new P(b.x + 1); return b; }
function apply(f: (p: P, q: mut<P>) => int32, p: mut<P>): int32 { return f(p, p); }
async function wait(): Task<int32> { return 1; }
`;

// The bodies of the functions, and the result.
export const programs = {
    read: ["let b = new Box(1); return see(b.p) + two(b.p, b.p);", 102],
    loop: [
        "let p = new P(3); let all: int32 = 0; for (let i: int32 = 0; i < 3; i += 1) { all += see(p); p.x += 1; } return all;",
        12,
    ],
    chosen: ["const p = new P(3); const q = new P(4); return see(two(p, q) > 1 ? p : q);", 3],
    receiver: ["let b = new Box(1); b.add(b.p); return b.p.x * 10 + b.p.y;", 21],
    other: ["let p = new P(3); return both(p, p);", 3],
    later: ["let p = new P(3); return after(p, change(p));", 304],
    earlier: ["let p = new P(3); return two(new P(change(p)), p);", 404],
    replaced: ["let p = new P(3); return after(p, fresh(p).x);", 304],
    moved: ["let p = new P(3); return two(p, move(p));", 303],
    value: ["let p = new P(3); return apply((a, b) => { b.x = 8; return a.x; }, p);", 3],
};

export function inputExamples() {
    const names = Object.keys(programs).map(name => "go_" + name);
    const source =
        types +
        names.map((name, i) => `export function ${name}(): int32 { ${Object.values(programs)[i][0]} }`).join("\n");
    return { name: "copies", source, calls: names.map((call, i) => ({ call, gives: Object.values(programs)[i][1] })) };
}

// Random calls. The compiler evaluates the same functions and makes every copy.
function random(seed) {
    let state = (seed * 2654435761) >>> 0;
    return count => {
        state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
        return (state >>> 8) % count;
    };
}

function body(next) {
    const places = ["p", "q", "b.p"],
        place = () => places[next(3)];
    const number = depth => {
        const form = next(depth > 2 ? 4 : 9);
        if (form === 0) {
            return place() + ".x";
        }
        if (form === 1) {
            return String(next(9));
        }
        if (form === 2) {
            return `change(${place()})`;
        }
        if (form === 3) {
            return `see(${place()})`;
        }
        if (form === 4) {
            return `after(${value(depth + 1)}, ${number(depth + 1)})`;
        }
        if (form === 5) {
            return `two(${value(depth + 1)}, ${value(depth + 1)})`;
        }
        if (form === 6) {
            return `both(${place()}, ${place()})`;
        }
        if (form === 7) {
            return `three(${value(depth + 1)}, ${number(depth + 1)}, ${place()})`;
        }
        return `(${number(depth + 1)} > 50 ? ${number(depth + 1)} : ${number(depth + 1)})`;
    };
    const value = depth => {
        const form = next(depth > 2 ? 3 : 6);
        if (form < 3) {
            return place();
        }
        if (form === 3) {
            return `fresh(${place()})`;
        }
        if (form === 4) {
            return `new P(${number(depth + 1)})`;
        }
        return `(${number(depth + 1)} > 9 ? ${place()} : ${place()})`;
    };
    const lines = Array.from({ length: 4 }, () => {
        const form = next(4);
        if (form === 0) {
            return `b.add(${place()});`;
        }
        if (form === 1) {
            return `${place()} = ${value(0)};`;
        }
        if (form === 2) {
            return `for (let i: int32 = 0; i < 2; i += 1) all += ${number(0)} % 1000;`;
        }
        return `all += ${number(0)} % 1000;`;
    });
    return `let p = new P(1); let q = new P(2); let b = new Box(3); let all: int32 = 0; ${lines.join(" ")} return all * 7 + p.x + q.x * 3 + b.p.y;`;
}

export async function inputs(compiler, { count, start }, options) {
    const names = Array.from({ length: count }, (_, i) => "go" + i);
    const three =
        "function three(a: P, n: int32, b: mut<P>): int32 { b.x = b.x % 100 + n % 100; return a.x % 1000 + n % 1000; }\n";
    const small = types.replaceAll("a.x * 100 + b", "a.x % 1000 * 10 + b");
    const functions = names.map((name, i) => `function ${name}(): int32 { ${body(random(start + i))} }`);
    const settled = names.map(name => `    if (${name}() !== comptime(${name}())) return "${name}";`);
    const source =
        small +
        three +
        functions.join("\n") +
        `\nexport function differs(): string {\n${settled.join("\n")}\n    return "";\n}`;
    const sample = { name: "input order " + start, source, calls: [{ call: "differs", gives: "" }] };
    const { counts } = await runSet(compiler, [inputExamples(), sample], options);
    return { start, comparisons: count, ...counts };
}
