import { numbered, startLog } from "../../support/owners.mjs";

// Conditions of several parts about a union `w: Tx | K | null`, in which somebody has to finish the `Tx`. For each way of a condition
// there are two programs. One needs the type of `w` to be `K | null` there, and the other one that nothing is owed. Both are right, or
// both are wrong. `possible` says whether a `Tx` can be there when the condition runs, without asking the compiler.
const head = `${numbered}
class Tx { id: int32; constructor(log: Logs) { this.id = fresh(log); } @finish end(this: owned<Tx>): void { record(this.id); } }
class K { id: int32; constructor(log: Logs) { this.id = fresh(log); } @drop end(this: mut<K>): void { record(this.id); } }
type U = Tx | K | null;
function settle(w: owned<U>): void { if (is<Tx>(w)) { move(w).end(); } }
function view(w: K | null): void { }
function flip(b: boolean): boolean { return !b; }
function put(w: mut<U>): boolean { return true; }
function make(log: Logs, w: int32): U { return w === 0 ? new Tx(log) : w === 1 ? new K(log) : null; }
`;

export const members = ["Tx", "K", "null"];
const tests = [
    ["null", w => `${w} === null`],
    ["null", w => `null === ${w}`],
    ["Tx", w => `is<Tx>(${w})`],
    ["K", w => `is<K>(${w})`],
    ["Tx,K", w => `${w} !== null`],
];

// Numbers that look random and are the same each time.
export function random(seed) {
    let at = seed * 7919 + 13;
    return n => {
        at = (Math.imul(at, 1103515245) + 12345) >>> 0;
        return (at >>> 9) % n;
    };
}

// A part of a condition has a text, and `run` gives what it does with a state: the member in `w` and the values of the names. The answer
// is a list of states with the answer of the part, because `put` can store any member.
const answer = value => at => [[at, value]];
const then = (first, next) => at => first.run(at).flatMap(([to, yes]) => next(yes)(to));
const test = ([arms, text]) => ({ text, run: at => [[at, arms.split(",").includes(at.w)]] });
const flag = name => ({ text: () => name, run: at => [[at, at[name]]] });
const not = one => ({ text: w => `!(${one.text(w)})`, run: at => one.run(at).map(([to, yes]) => [to, !yes]) });
const and = (one, two) => ({
    text: w => `(${one.text(w)}) && (${two.text(w)})`,
    run: then(one, yes => (yes ? two.run : answer(false))),
});
const or = (one, two) => ({
    text: w => `(${one.text(w)}) || (${two.text(w)})`,
    run: then(one, yes => (yes ? answer(true) : two.run)),
});
const choice = (one, two, three) => ({
    text: w => `(${one.text(w)}) ? (${two.text(w)}) : (${three.text(w)})`,
    run: then(one, yes => (yes ? two.run : three.run)),
});

export function parts(pick) {
    const from = list => list[pick(list.length)];
    const atom = () => {
        const kind = pick(20);
        if (kind < 10) {
            return test(from(tests));
        }
        if (kind === 18) {
            return { text: () => "true", run: answer(true) };
        }
        if (kind === 19) {
            return { text: w => `put(${w})`, run: at => members.map(w => [{ ...at, w }, true]) };
        }
        const name = from(["b", "c"]);
        return from([
            flag(name),
            { text: () => `flip(${name})`, run: at => [[at, !at[name]]] },
            { text: () => `(${name}0 ?? false)`, run: at => [[at, at[name]]] },
        ]);
    };
    const build = depth => {
        if (depth === 0 || pick(7) === 0) {
            return atom();
        }
        const kind = from(["and", "and", "or", "or", "not", "choice"]),
            one = build(depth - 1);
        if (kind === "not") {
            return not(one);
        }
        const two = build(depth - 1);
        return kind === "and" ? and(one, two) : kind === "or" ? or(one, two) : choice(one, two, build(depth - 1));
    };
    return build;
}

// All conditions of one to three tests: the three members, and a flag for each position, each also negated, in every shape.
export function* every() {
    const at = name => [...[tests[0], tests[2], tests[3]].map(test), flag(name)].flatMap(one => [one, not(one)]);
    const joins = [and, or, (one, two) => not(and(one, two)), (one, two) => not(or(one, two))];
    for (const one of at("b")) {
        yield one;
    }
    for (const one of at("b")) {
        for (const two of at("c")) {
            for (const join of joins) {
                yield join(one, two);
            }
        }
    }
    for (const one of at("b")) {
        for (const two of at("c")) {
            for (const three of at("d")) {
                yield choice(one, two, three);
                for (const inner of joins) {
                    for (const outer of [and, or]) {
                        yield outer(inner(one, two), three);
                        yield outer(one, inner(two, three));
                    }
                }
            }
        }
    }
}

export const inputs = "log: Logs, b: boolean, c: boolean, d: boolean, b0: boolean | null, c0: boolean | null";
export const given = "log, b, c, d, b ? true : null, c ? true : null";
export const branch = (test, taken, asked, rest) =>
    taken ? `if (${test}) { ${asked} } else { ${rest} }` : `if (${test}) { ${rest} } else { ${asked} }`;
const owned = around => (x, test, taken) => {
    const end = `settle(move(${x})); return;`;
    return {
        typed: around(branch(test, taken, `view(${x}); ${end}`, end)),
        duty: around(branch(test, taken, "return;", end)),
    };
};
const lent = around => (x, test, taken) => ({
    typed: around(branch(test, taken, `view(${x});`, "")),
    duty: around(branch(test, taken, `${x} = new Tx(log);`, "")),
});
const holder =
    method => `class H { w: origins<U, w>; log: origins<Logs, log>; b: boolean; c: boolean; constructor(w: owned<U>, log: Logs, b: boolean, c: boolean) { this.w = move(w); this.log = log.clone(); this.b = b; this.c = c; }
    @finish close(this: owned<H>): void { settle(move(this.w)); } ${method} }`;

// `call` runs the program with a member that `make` gives, and ends what is left.
const places = [
    {
        id: "local",
        x: "w",
        call: `f(make(log, w), ${given});`,
        make: owned(text => `function f(w0: owned<U>, ${inputs}): void { let w = move(w0); ${text} }`),
    },
    {
        id: "field",
        x: "this.w",
        call: "new H(make(log, w), log, b, c).f();",
        make: owned(text =>
            holder(
                `@finish f(this: owned<H>): void { const b = this.b; const c = this.c; const b0: boolean | null = b; const c0: boolean | null = c; ${text} }`,
            ),
        ),
    },
    {
        id: "lent",
        x: "w",
        call: `let held = make(log, w); f(held, ${given}); settle(move(held));`,
        make: lent(text => `function f(w: mut<U>, ${inputs}): void { ${text} }`),
    },
    {
        id: "field of a lent object",
        x: "this.w",
        call: `let held = new H(make(log, w), log, b, c); held.f(${given}); move(held).close();`,
        make: lent(text => holder(`f(this: mut<H>, ${inputs}): void { ${text} }`)),
    },
    {
        id: "element",
        x: "w[0]",
        call: `let held: U[1] = [make(log, w)]; f(held, ${given}); const [one] = move(held); settle(move(one));`,
        make: lent(text => `function f(w: mut<U[1]>, ${inputs}): void { ${text} }`),
    },
    // The condition of a loop, and the way out of it.
    {
        id: "loop",
        x: "w",
        call: `f(make(log, w), ${given});`,
        make: (x, test, taken) => {
            const around = asked =>
                `function f(w0: owned<U>, ${inputs}): void { let w = move(w0); let round: int32 = 0; while (${taken ? `!(${test})` : test}) { settle(move(w)); w = null; round += 1; if (round > 2) return; } ${asked} }`;
            return { typed: around("view(w); settle(move(w));"), duty: around("") };
        },
    },
];

export const answers = [true, false];

// Both programs for each way of the condition that some value takes. `run` of the second one gives how many objects were made and not
// ended, or ended twice.
function* ways(condition, place) {
    const text = condition.text(place.x),
        run = `
export function run(): int32 {
    let wrong: int32 = 0;
    for (let i: int32 = 0; i < 24; i += 1) {
        ${startLog()} const w = i % 3; const b = i % 2 === 0; const c = i % 4 < 2; const d = i % 8 < 4;
        { ${place.call} }
        if (released() < 0) wrong += 1;
    }
    return wrong;
}
`;
    for (const taken of answers) {
        const left = members
            .flatMap(w =>
                answers.flatMap(b => answers.flatMap(c => answers.flatMap(d => condition.run({ w, b, c, d })))),
            )
            .filter(([, yes]) => yes === taken)
            .map(([to]) => to.w);
        // The tests contradict each other, and nothing gets there.
        if (left.length === 0) {
            continue;
        }
        const { typed, duty } = place.make(place.x, text, taken);
        yield {
            name: `${place.id} / ${text} / ${taken}`,
            typed: head + typed,
            duty: head + duty + run,
            possible: left.includes("Tx"),
        };
    }
}

export function* programs(count, seed = 1) {
    const pick = random(seed),
        build = parts(pick);
    for (let next = 0; next < count; next += 1) {
        yield* ways(build(1 + pick(3)), places[next % places.length]);
    }
}

// Each `step`th of all conditions with up to three tests.
export function* small(step, first = 0) {
    let next = 0;
    for (const condition of every()) {
        if (next++ % step === first) {
            yield* ways(condition, places[0]);
        }
    }
}
