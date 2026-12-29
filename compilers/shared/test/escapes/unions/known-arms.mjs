import { numbered, startLog } from "../../support/owners.mjs";

// An owner whose type is a union with an arm that somebody has to finish. A program is a sequence of steps, and `follow` says what is
// known after each step. That is the rule in its simplest form: how much a value can need at most, which arms the checker still allows,
// and the larger answer where paths meet. The compiler has to refuse a program exactly if the value of an arm that somebody has to finish
// would get lost, or a missing value is used. An error comes from a written `throw` or from the end of a task. It can lead to a handler
// of the same function, and it can hit a return whose value nobody gets then.

const log = "Logs";
const lines = fixture => [
    numbered,
    ...["Tx", "Ty"].map(
        name =>
            `class ${name} { id: int32; constructor(log: ${log}) { this.id = fresh(log); } @finish end(this: owned<${name}>): void { record(this.id); } }`,
    ),
    `class K { id: int32; constructor(log: ${log}) { this.id = fresh(log); } @drop close(this: mut<K>): void { record(this.id); } }`,
    'function may(fails: boolean): void { if (fails) throw new Error("on the way"); }',
    "async function tick(): Task<void> { }",
    fixture?.start ??
        'async function start(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }',
    "function late(): void { const t = start(); }",
];
const values = { Tx: "new Tx(log)", Ty: "new Ty(log)", K: "new K(log)", null: "null", int32: "7", "int32[]": "[1, 2]" };
const finished = ["Tx", "Ty"];
const unions = [
    ["Tx", "null"],
    ["Tx", "K"],
    ["Tx", "K", "null"],
    ["Tx", "Ty", "null"],
    ["Tx", "Ty", "K"],
    ["Tx", "int32"],
    ["Tx", "int32[]", "null"],
    ["Tx", "Ty", "K", "int32"],
];

const needs = { Tx: 3, Ty: 3, K: 2, "int32[]": 1, int32: 0, null: 0 },
    most = arms => Math.max(0, ...[...arms].map(arm => needs[arm]));
const testOf = (arm, x) => (arm === "null" ? `${x} === null` : `is<${arm}>(${x})`);

// What a value can need at most, whether there can be none, and the arms that the checker still allows. The checker knows less than the
// rule: a declaration and a move give the written type. In a handler it is `vague` which arms these are, because the checker takes every
// call as one that can fail. No test stands there before the next store.
class Point {
    constructor(need, seen, absent = false, vague = false) {
        this.need = need;
        this.seen = new Set(seen);
        this.absent = absent;
        this.vague = vague;
    }
    with(other) {
        return other === null
            ? this
            : new Point(
                  Math.max(this.need, other.need),
                  [...this.seen, ...other.seen],
                  this.absent || other.absent,
                  this.vague || other.vague,
              );
    }
    // After a test that leaves these arms.
    only(allowed) {
        const seen = [...this.seen].filter(allowed);
        return new Point(Math.min(this.need, most(seen)), seen);
    }
    size() {
        return this.need * 100 + this.seen.size * 4 + (this.vague ? 2 : 0) + (this.absent ? 1 : 0);
    }
    // Somebody has to finish a value there.
    owed() {
        return this.need === 3;
    }
}
const joined = (a, b) => (a === null ? b : a.with(b));

// Walks over the steps. The point is null where no path leads. `wrong` is set if a value is lost or missing, and `odd` if a step cannot
// be written there, because the checker knows the answer of a test or the type does not fit.
function follow(steps, start, state) {
    let at = start;
    for (const step of steps) {
        if (at === null) {
            state.odd = true;
            return null;
        }
        const [kind] = step;
        const region = state.regions.at(-1);
        if ((["store", "leave"].includes(kind) || (kind === "may" && region === undefined)) && at.owed()) {
            state.wrong = true;
        }
        if (at.vague && ["test", "end", "carry"].includes(kind)) {
            state.odd = true;
            return at;
        }
        if (kind === "may" && region !== undefined) {
            region.arrived = joined(region.arrived, at);
        }
        if (kind === "store") {
            at = new Point(needs[step[1]], [step[1]]);
        } else if (kind === "leave") {
            at = null;
        } else if (kind === "branch") {
            at = joined(follow(step[1], at, state), follow(step[2], at, state));
        } else if (kind === "loop") {
            for (let size = -1; size !== at.size();) {
                size = at.size();
                at = at.with(follow(step[1], at, state));
            }
        } else if (kind === "region") {
            const own = { arrived: null };
            state.regions.push(own);
            const end = follow(step[1], at, state);
            state.regions.pop();
            const caught = own.arrived;
            if (caught === null) {
                state.odd = true;
                return at;
            }
            at = joined(end, follow(step[2], new Point(caught.need, caught.seen, caught.absent, true), state));
        } else if (kind !== "may") {
            if (at.absent) {
                state.wrong = true;
            }
            if (kind === "test") {
                const yes = at.only(arm => arm === step[1]),
                    no = at.only(arm => arm !== step[1]);
                if (yes.seen.size === 0 || no.seen.size === 0) {
                    state.odd = true;
                    return at;
                }
                at = joined(follow(step[2], yes, state), follow(step[3], no, state));
            } else if (kind === "end" || kind === "settle") {
                if (kind === "end" && (at.seen.size !== 1 || most(at.seen) !== 3)) {
                    state.odd = true;
                }
                at = new Point(0, state.union, true);
            } else if (kind === "change") {
                at = new Point(most(state.union), state.union);
            }
            // A value whose type is one class is known by this type.
            else {
                at = new Point(at.seen.size === 1 && !state.whole ? most(at.seen) : at.need, state.union);
            }
        }
    }
    return at;
}

// The text of the steps. `x` is the place, and each choice has an input of its own, so that every path can be taken.
function write(steps, place, used) {
    const { x, whole = x, type = "U" } = place;
    const block = inner => `{ ${write(inner, place, used)} }`,
        next = () => "c" + used.count++;
    return steps
        .map(step => {
            const [kind] = step;
            if (kind === "store") {
                return `${x} = ${values[step[1]]};`;
            }
            if (kind === "may") {
                return [c => `may(${c});`, c => `if (${c}) late();`, c => `if (${c}) { const t = start(); }`][step[1]](
                    next(),
                );
            }
            if (kind === "region") {
                return `try ${block(step[1])} catch (e) ${block(step[2])}`;
            }
            if (kind === "leave") {
                return "return;";
            }
            if (kind === "branch") {
                return `if (${next()}) ${block(step[1])}${step[2].length === 0 ? "" : ` else ${block(step[2])}`}`;
            }
            if (kind === "loop") {
                const c = next();
                return `for (let i${c} = 0; ${c} && i${c} < 2; i${c} += 1) ${block(step[1])}`;
            }
            if (kind === "test") {
                return `if (${step[4] ? "!(" : ""}${testOf(step[1], x)}${step[4] ? ")" : ""}) ${block(step[4] ? step[3] : step[2])} else ${block(step[4] ? step[2] : step[3])}`;
            }
            if (kind === "end") {
                return `move(${x}).end();`;
            }
            if (kind === "settle") {
                return `settle(move(${x}));`;
            }
            if (kind === "change") {
                return `change(${x});`;
            }
            const y = "y" + used.count;
            used.count += 1;
            return `const ${y}: ${type} = move(${whole}); ${whole} = move(${y});`;
        })
        .join(" ");
}

// Numbers that look random and are the same each time.
function random(seed) {
    let at = seed;
    return count => {
        at = (Math.imul(at, 1103515245) + 12345) >>> 0;
        return (at >>> 8) % count;
    };
}

function steps(pick, union, kinds, depth) {
    const inner = () => steps(pick, union, kinds, depth - 1),
        arm = () => union[pick(union.length)];
    return Array.from({ length: pick(depth + 2) }, () => {
        const kind = kinds[pick(kinds.length)];
        if (depth === 0 && ["branch", "loop", "test", "region"].includes(kind)) {
            return ["store", arm()];
        }
        if (kind === "may") {
            return ["may", pick(3)];
        }
        if (kind === "region") {
            return ["region", [...inner(), ["may", pick(3)], ...inner()], inner()];
        }
        if (kind === "store") {
            return ["store", arm()];
        }
        if (kind === "branch") {
            return ["branch", inner(), pick(2) === 0 ? [] : inner()];
        }
        if (kind === "loop") {
            return ["loop", inner()];
        }
        if (kind !== "test") {
            return [kind];
        }
        const asked = arm(),
            ends = finished.includes(asked) && kinds.includes("end") && pick(3) !== 0;
        return ["test", asked, ends ? [["end"]] : inner(), inner(), pick(3) === 0];
    });
}

const all = [
    "store",
    "store",
    "test",
    "test",
    "test",
    "branch",
    "loop",
    "may",
    "region",
    "leave",
    "settle",
    "change",
    "carry",
];
const helpers = union => {
    const rest = union
        .filter(arm => finished.includes(arm))
        .map(arm => `if (${testOf(arm, "x")}) { move(x).end(); return; }`);
    return [
        `type U = ${union.join(" | ")};`,
        `function settle(x: owned<U>): void { ${rest.join(" ")} }`,
        "function change(x: mut<U>): void {}",
    ];
};
const flags = count => Array.from({ length: count }, (_, at) => `, c${at}: boolean`).join("");
const given = count => Array.from({ length: count }, (_, at) => `, c${at}`).join("");
// Where the owner is: the steps that can be there, what it holds first, and the program around the text. The object of a field ends with
// it, or gives it to the caller.
const places = [
    {
        id: "local",
        x: "x",
        kinds: ["end", ...all],
        around: (text, first, n) => [`function work(log: ${log}${flags(n)}): void { let x: U = ${first}; ${text} }`],
    },
    {
        id: "input",
        x: "x",
        kinds: ["end", ...all],
        open: true,
        around: (text, first, n) => [
            `function inner(log: ${log}, x: owned<U>${flags(n)}): void { ${text} }`,
            `function work(log: ${log}${flags(n)}): void { inner(log, ${first}${given(n)}); }`,
        ],
    },
    {
        id: "field that ends",
        x: "this.x",
        kinds: ["end", ...all],
        open: true,
        around: (text, first, n) => [
            `class H { x: origins<U, x>; log: origins<${log}, log>;${flags(n).replace(/, (c\d: boolean)/g, " $1;")} constructor(x: owned<U>, log: ${log}${flags(n)}) { this.x = move(x); this.log = log.clone();${given(n).replace(/, (c\d)/g, " this.$1 = $1;")} }`,
            `    @finish close(this: owned<H>): void { const log = this.log.clone();${given(n).replace(/, (c\d)/g, " const $1 = this.$1;")} ${text} } }`,
            `function work(log: ${log}${flags(n)}): void { new H(${first}, log${given(n)}).close(); }`,
        ],
    },
    {
        id: "field of a new object",
        x: "this.x",
        kinds: ["store", "test", "branch", "loop", "may", "region", "change"],
        stays: true,
        assigned: true,
        around: (text, first, n) => [
            `class H { x: U; last: int32; constructor(log: ${log}${flags(n)}) { this.x = ${first}; ${text} this.last = 1; } @finish close(this: owned<H>): void { settle(move(this.x)); } }`,
            `function work(log: ${log}${flags(n)}): void { new H(log${given(n)}).close(); }`,
        ],
    },
    {
        id: "result",
        x: "x",
        kinds: ["end", ...all.filter(kind => kind !== "leave")],
        fails: true,
        around: (text, first, n, fixture) => [
            `function give(log: ${log}${flags(n)}): U { try { let x: U = ${first}; const t: ${fixture?.type ?? "Task<void>"} | null = c${n - 1} ? start() : null; ${text} return move(x); } catch (e) { return ${first}; } }`,
            `function work(log: ${log}${flags(n)}): void { settle(give(log${given(n)})); }`,
        ],
    },
    {
        id: "field of a record",
        x: "r.x",
        whole: "r",
        type: "R",
        kinds: ["store", "test", "branch", "loop", "change", "carry"],
        stays: true,
        around: (text, first, n) => [
            "type R = { x: U, n: int32 };",
            "function accept(r: owned<R>): void { let { x } = move(r); settle(move(x)); }",
            `function work(log: ${log}${flags(n)}): void { let r: R = { x: ${first}, n: 1 }; ${text} accept(move(r)); }`,
        ],
    },
];

// What the program does with all sequences of answers that `work` can get.
const run = n =>
    `export function run(way: int32): int32 { ${startLog()} try { work(log${Array.from({ length: n }, (_, at) => `, ((way >> ${at}) & 1) === 1`).join("")}); } catch (e) {} return released(); }`;

export function* programs(count, fixture) {
    const pick = random(7),
        seen = new Set();
    for (let made = 0; made < count;) {
        const union = unions[pick(unions.length)],
            place = places[pick(places.length)],
            first = union[pick(union.length)];
        const body = steps(pick, union, place.kinds, 2);
        const state = { wrong: false, odd: false, regions: [], union, whole: place.whole !== undefined };
        const end = follow(body, new Point(place.open ? 3 : needs[first], place.assigned ? [first] : union), state);
        if (end !== null && ((!place.stays && end.owed()) || (place.fails && end.absent))) {
            state.wrong = true;
        }
        if (body.length === 0 || state.odd) {
            continue;
        }
        const used = { count: 0 },
            text = write(body, place, used);
        if (place.fails) {
            used.count += 1;
        }
        if (used.count > 5) {
            continue;
        }
        const source = [
            ...lines(fixture),
            ...helpers(union),
            ...place.around(text, values[first], used.count, fixture),
            run(used.count),
        ].join("\n");
        if (seen.has(source)) {
            continue;
        }
        seen.add(source);
        made += 1;
        yield {
            name: `${place.id} / ${union.join(" | ")} / ${first} / ${text}`,
            source,
            wrong: state.wrong,
            ways: 1 << used.count,
        };
    }
}

// Every object that was made has ended once.
export const endedOnce = result => result >= 0;
