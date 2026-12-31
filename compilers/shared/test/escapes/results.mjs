import { counterLog, startLog } from "../support/owners.mjs";

// Results that nobody gets, one after the other in one body. Each return has a release that fails, and its error leads to the next
// one: in a handler, in a finalizer, behind a region, or after the rounds of a loop. The model says what happens.
const head = fixture => `
async function tick(): Task<void> { }
${fixture?.start ?? 'async function start(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }'}
${counterLog("int64")}
function mark(l: Logs, d: int64): void { recordCount(l.value.n, (countOf(l.value.n) * 10 + d) % 1000000007); }
class R { l: Logs; d: int64; constructor(l: Logs, d: int64) { this.l = l.clone(); this.d = d; } @drop end(this: mut<R>): void { mark(this.l, this.d); } }
function take(r: owned<R>): void { }
class Bad { @drop end(this: mut<Bad>): void { const t = start(); } }
function see(b: Bad): void { }
function* steps(): Sequence<int32> { try { yield 1; yield 2; } finally { throw new Error("sequence"); } }
`;

// The return, and what fails on its way out. `d` gives the next digit.
const leaves = [
    ["task beside it", d => `const t = start(); return new R(l, ${d()});`],
    [
        "task outside of a loop",
        d => `const t = start(); while (true) { const m = new R(l, ${d()}); return new R(l, ${d()}); }`,
    ],
    ["task inside of a scope", d => `const m = new R(l, ${d()}); { const t = start(); return new R(l, ${d()}); }`],
    ["temporary", d => `const t = start(); return pass(start(), new R(l, ${d()}));`],
    [
        "sequence",
        d =>
            `for (const x of steps()) { const m = new R(l, ${d()}); return new R(l, ${d()}); } throw new Error("no step");`,
    ],
    ["drop method", d => `const b = new Bad(); return new R(l, ${d()});`],
    ["closure", d => `const b = new Bad(); const g = move((): void => see(b)); return new R(l, ${d()});`],
    ["on one path", d => `const t = start(); if (n > 0) { return new R(l, ${d()}); } return new R(l, ${d()});`],
];

// What the region has beside the return.
const besides = [
    ["nothing", () => ""],
    ["owner", (d, i) => `const o${i} = new R(l, ${d()}); `],
    ["owner on some paths", (d, i) => `const o${i} = new R(l, ${d()}); if (n > 0) { take(move(o${i})); } `],
];

const fixedFinally = text => text.replaceAll(/return new R\(l, [^;]+\);/g, 'throw new Error("again");');

// How the error of `inner` leads to `next`.
const steps = [
    ["handler", (inner, next) => `try { ${inner} } catch { ${next} }`],
    ["finalizer", (inner, next) => `try { ${inner} } finally { ${fixedFinally(next)} }`],
    ["behind", (inner, next) => `try { ${inner} } catch { } ${next}`],
    [
        "rounds",
        (inner, next) => `for (let i: int32 = 0; i < 2; i += 1) { try { ${inner} } catch { continue; } } ${next}`,
    ],
    ["region in a finalizer", (inner, next) => `try { ${inner} } finally { try { ${fixedFinally(next)} } catch { } }`],
    [
        "region in a handler",
        (inner, next, d) => `try { ${inner} } catch { try { ${next} } catch { } } return new R(l, ${d()});`,
    ],
    ["handler and finalizer", (inner, next, d) => `try { ${inner} } catch { ${next} } finally { mark(l, ${d()}); }`],
];

const ends = [
    ["return", d => `return new R(l, ${d()});`],
    ["throw", () => 'throw new Error("again");'],
    ["failed return", (d, leave) => leave(d)],
];

function text(chain, leave, beside, end, fixture) {
    let digit = 0,
        names = 0;
    const more = () => beside(d, (names += 1));
    const d = () => (digit = (digit % 9) + 1);
    let body = more() + leave(d);
    chain.forEach(([, step], i) => {
        const next = i + 1 === chain.length ? end(d, leave) : more() + leave(d);
        body = step(body, next, d);
        // The next region is around this one, and has something of its own.
        if (i + 1 < chain.length) {
            body = more() + body;
        }
    });
    return `${head(fixture)}function pass(t: owned<${fixture?.type ?? "Task<void>"}>, r: owned<R>): R { return move(r); }
function f(l: Logs, n: int32): R { ${body} }
export function run(n: int32): string { ${startLog("l")} let code: int32 = 0; try { const r = f(l, n); mark(l, 0); } catch { code = 1; } return \`\${countOf(l.value.n)} \${code}\`; }`;
}

// One of `every`, from `from` on: `{ name, text }`. The input of `run` is 0 or 1.
export function* programs(every = 1, from = 0, fixture) {
    let count = 0;
    let chains = [[]];
    for (let length = 1; length <= 3; length += 1) {
        chains = chains.flatMap(chain => steps.map(step => [...chain, step]));
        for (const chain of chains) {
            for (const leave of leaves) {
                for (const beside of besides) {
                    for (const end of ends) {
                        count += 1;
                        if (count % every !== from) {
                            continue;
                        }
                        yield {
                            name: [chain.map(row => row[0]).join(", "), leave[0], beside[0], end[0]].join(" / "),
                            text: text(chain, leave[1], beside[1], end[1], fixture),
                        };
                    }
                }
            }
        }
    }
}
