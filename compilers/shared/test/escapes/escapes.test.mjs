// Rules that hold for a great number of combinations. The programs are made, not written out, and each has a twin that is right.
import assert from "node:assert/strict";
import { test } from "node:test";
import { boundary } from "../cases/boundary.mjs";
import { closing } from "../cases/generated/releases.mjs";
import { least, programs as bodies } from "./unions/bodies.mjs";
import { programs as conditions, small } from "./unions/conditions.mjs";
import { programs as described } from "./described.mjs";
import { programs as functionHolders } from "./function-holders.mjs";
import { programs as functionSlots } from "./function-slots.mjs";
import { programs as givenAway } from "./given-away.mjs";
import { judge } from "./unions/judge.mjs";
import { programs as knownArms } from "./unions/known-arms.mjs";
import { programs as led } from "./led.mjs";
import { withLibrary } from "./threads/library.mjs";
import { programs as noOwner } from "./no-owner.mjs";
import { programs as shapes } from "./open/shapes.mjs";
import { programs as numberBounds, random } from "./number-bounds.mjs";
import { programs as openTypes } from "./open/types.mjs";
import { programs as openWays } from "./open/ways.mjs";
import { programs as results } from "./results.mjs";
import { agree, check, compare, cover, decide, outcome, repeat } from "./outcomes.mjs";
import { programs as threadBodies } from "./threads/bodies.mjs";
import { programs as threads } from "./threads/transfer.mjs";
import { programs as waysIn } from "./ways-in.mjs";
import { programs as waysOut } from "./ways-out.mjs";
import { writes } from "./unions/writes.mjs";

// Keep the native effects identical to the case boundary. Only record and notes are called here.
const lines = boundary.text.split("\n");
const events = {
    ...boundary,
    text: lines
        .filter(
            (line, i) =>
                line.startsWith("import ") ||
                /^export declare function (record|notes)\(/.test(line) ||
                /^export declare function (record|notes)\(/.test(lines[i + 1]),
        )
        .join("\n"),
};
const alone = source =>
    source.includes('from "./boundary"')
        ? {
              modules: [
                  { instance: "app", module: "entry", logical: "entry.ts", path: "src/entry.ts", text: source },
                  events,
              ],
              library: true,
          }
        : { source, library: true };

function ledProject(text, row) {
    if (!row.native) {
        return alone(text);
    }
    const project = withLibrary(text, ["free", "keep", "tied"]);
    project.modules.push(events);
    return project;
}

test("no way into an object that stays lets a loan of a local in", () => {
    assert.equal(check(waysIn(), alone), 1848);
});
test("no container takes a loan of a local out of its function", () => {
    assert.equal(check(waysOut(), alone), 2295);
});
test("no container takes something to another thread that belongs to one", () => {
    assert.equal(check(threads(), withLibrary), 3812);
});
test("no method of an object for another thread does what is tied to one", () => {
    assert.equal(check(threadBodies(), withLibrary), 462);
});
test("the ordinary release sample covers every legal pair of place, transfer and use", () => {
    function coverage(rows) {
        const names = new Set(),
            pairs = [new Set(), new Set(), new Set()];
        for (const { name } of rows) {
            assert.ok(!names.has(name), name);
            names.add(name);
            const parts = name.split(" / ");
            assert.equal(parts.length, 3);
            for (const [i, set] of pairs.entries()) {
                set.add(parts.toSpliced(i, 1).join(" / "));
            }
        }
        return { names, pairs };
    }
    const all = coverage(givenAway());
    assert.equal(all.names.size, 9135);
    assert.deepEqual(
        all.pairs.map(set => set.size),
        [595, 261, 665],
    );
    const ordinary = coverage(givenAway(8));
    assert.ok(ordinary.names.isSubsetOf(all.names));
    assert.deepEqual(ordinary.pairs, all.pairs);
    assert.deepEqual(coverage(givenAway(8, true)).names, ordinary.names);
});
test("a place whose value was given away is not used before it has another one", () => {
    assert.equal(check(givenAway(8), alone), 1204);
});
test("nothing is taken from a place that does not own it", () => {
    assert.equal(check(noOwner(), alone), 208);
});
test("a value of an open type keeps a loan as a class in its place does", () => {
    assert.equal(compare(openTypes(), alone), 1800);
});
test("the first function of a slot counts, and not only the one that is stored later", () => {
    assert.deepEqual(cover(functionSlots(), withLibrary), [1645, 1067]);
});
test("a function in a holder keeps its construction effects and its release duty", () => {
    assert.equal(check(functionHolders(), withLibrary), 2324);
});
test("a task started as a statement cannot fail the scope that starts it", () => {
    const source = `
        import { finish } from "lang:classes";
        class Ticket { @finish end(this: owned<Ticket>): void { } }
        async function start(): Task<void> { throw new Error("later"); }
        export function run(): void {
            const ticket = new Ticket();
            start();
            move(ticket).end();
        }`;
    const kept = text => text.replace("start();", "{ const t = start(); }");
    const cleanup =
        source.replace('throw new Error("later");', 'try { await wait(); } finally { throw new Error("close"); }') +
        "\nasync function wait(): Task<void> {}";
    // Failure during execution alone cannot be observed by closing the task.
    assert.equal(outcome(alone(source)), "accepted");
    assert.equal(outcome(alone(kept(source))), "accepted");
    assert.equal(outcome(alone(cleanup)), "accepted");
    assert.deepEqual(outcome(alone(kept(cleanup))), ["FINISH02"]);
});

test("a union has to be finished exactly where an arm is possible that needs it", () => {
    assert.deepEqual(decide(knownArms(4000), alone, ["FINISH02", "LOCAL01", "MOVE02"]), [1197, 2803]);
});

// These come in pairs too. With EVERY=1 a test takes all of them, which are many minutes. FROM is below EVERY and says which ones a
// run takes. A backend runs those that are accepted.
const some = usual => [Number(process.env.EVERY ?? usual), Number(process.env.FROM ?? 0)];
const instances = row => [row.generic, row.written];

test("a handler or a finalizer that only a failed release leads to counts like any other one", () => {
    const { count, accepted } = agree(led(...some(61)), ledProject, row => [row.released, row.thrown]);
    assert.ok(count > 1000 && accepted > 500, `${accepted} of ${count}`);
});
test("a generic function is accepted for a type that can fail if it is with the type written into it", () => {
    const { count, accepted } = agree(openWays(...some(397)), alone, instances);
    assert.ok(count > 100 && accepted > 100, `${accepted} of ${count}`);
});
test("what the error of a type parameter leads to is accepted like with the type written into it", () => {
    const { count, accepted } = agree(shapes(...some(4)), alone, instances);
    assert.ok(count > 400 && accepted > 400, `${accepted} of ${count}`);
});
test("a generic discard and a sequence step retain the possible failure of ending T", () => {
    const source = `
        import { drop } from "lang:classes";
        import { Clone } from "lang:capabilities";
        import { operators } from "lang:arithmetic";
        import { Sequence } from "lang:sequences";
        async function none(): Task<void> {}
        async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
        class Loud implements Clone { constructor() {} [operators.clone](this: Loud): Loud { return new Loud(); } @drop end(this: mut<Loud>): void { const t = start(); } }
        type Bad = Loud;
        export function test(): void { run<Bad>(new Loud()); }
    `;
    assert.equal(
        outcome(
            alone(
                source +
                    `
        function give<T extends Clone>(a: owned<T>): origins<T, a> { return move(a); }
        function run<T extends Clone>(a: owned<T>): void { give<T>(move(a)); }
    `,
            ),
        ),
        "accepted",
    );
    assert.equal(
        outcome(
            alone(
                source +
                    `
        function* give<T extends Clone>(a: owned<T>): Sequence<int32> { yield 1; }
        function run<T extends Clone>(a: owned<T>): void { for (const n of give<T>(move(a))) {} }
    `,
            ),
        ),
        "accepted",
    );
});
test("a body can have several results that nobody gets", () => {
    const refused = [];
    for (const { name, text } of results(...some(61))) {
        if (outcome(alone(text)) !== "accepted") {
            refused.push(name);
        }
    }
    assert.deepEqual(refused, []);
});
test("the members of a union have the order of the design in every text, or have none in every text", () => {
    const { count, accepted } = repeat(described(400, 3), source => ({ source, graph: true, library: true }));
    assert.ok(count > 300 && accepted > 150 && count - accepted > 40, `${accepted} of ${count}`);
});
test("a T of numeric types has an operation exactly if every type of its bound has it", () => {
    const [every, from] = some(19),
        wrong = [],
        known = new Map();
    const once = text => {
        if (!known.has(text)) {
            known.set(text, String(outcome(alone(text))));
        }
        return known.get(text);
    };
    let position = 0;
    for (const { name, generic, closed, codes, code } of numberBounds()) {
        position += 1;
        if (position % every !== from) {
            continue;
        }
        const found = [String(outcome(alone(generic))), ...closed.map(once)],
            wanted = [code, ...codes].map(expected => expected ?? "accepted");
        if (String(found) !== String(wanted)) {
            wrong.push(`${name}: ${found}, the rules say ${wanted}`);
        }
    }
    assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length} of ${position}`);
    assert.equal(position, 66 * 787); // Each unordered pair of the twelve types with every operation.
});
test("a random function with a bound of numeric types is accepted", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
        const { name, source } = random(seed);
        assert.equal(outcome(alone(source)), "accepted", name);
    }
});
// One of so many conditions with up to three tests: STEP=1 for all of them.
const step = Number(process.env.STEP ?? 61);
test("a condition of up to three tests frees a way of the duty exactly if a table of its values does", () => {
    const wrong = [];
    for (const { name, typed, duty, possible } of small(step)) {
        const wanted = possible ? "FINISH02" : "accepted",
            owes = outcome(alone(duty));
        if (String(owes) !== wanted || (outcome(alone(typed)) === "accepted") !== !possible) {
            wrong.push(`${name}: ${owes}`);
        }
    }
    assert.deepEqual(wrong, []);
});
test("nothing is owed on a way of a condition exactly where the type says so", () => {
    const wrong = [];
    let free = 0,
        count = 0;
    for (const { name, typed, duty, possible } of conditions(900)) {
        const type = outcome(alone(typed)),
            owes = outcome(alone(duty)),
            clear = owes === "accepted";
        count += 1;
        if (clear) {
            free += 1;
        }
        const sound = clear ? !possible : owes.every(code => code === "FINISH02");
        if (clear !== (type === "accepted") || !sound) {
            wrong.push(`${name}: ${type}, ${owes}`);
        }
    }
    assert.deepEqual(wrong, []);
    assert.ok(free > 300 && count - free > 300, `${free} of ${count}`);
});
test("a place behind a condition can be written over exactly where its type has nothing to finish, also after a change in between", () => {
    const wrong = [];
    let free = 0,
        count = 0;
    for (const { name, typed, duty, possible } of writes(1500)) {
        const type = outcome(alone(typed)),
            owes = outcome(alone(duty)),
            clear = owes === "accepted";
        count += 1;
        if (clear) {
            free += 1;
        }
        const sound = clear ? !possible : owes.every(code => code === "FINISH02");
        if (clear !== (type === "accepted") || !sound) {
            wrong.push(`${name}: ${type}, ${owes}`);
        }
    }
    assert.deepEqual(wrong, []);
    assert.ok(free > 150 && count - free > 500, `${free} of ${count}`);
});

test("a conditional replacement alone identifies the moved union owner at seed 1 position 354", () => {
    const sample = Array.from(bodies(355, 1, undefined, closing("start")))[354];
    assert.equal(sample.name, "generic");
    assert.match(sample.source, /b = given[.]pop[(][)]/);
    assert.equal(
        outcome({ source: sample.source, library: true, boundary: true, ambient: { app: ["lang:all"] } }),
        "accepted",
    );
});

// COUNT and SEED choose other bodies. A finding is shown with the smallest body that has it.
const [count, seed] = [Number(process.env.COUNT ?? 1500), Number(process.env.SEED ?? 1)];

test("a body that is accepted finishes what has to be finished, and uses no value that is missing", async () => {
    const wrong = ({ source, ways }) => (outcome(alone(source)) === "accepted" ? judge(source, ways).wrong : null);
    const failed = [];
    let accepted = 0,
        refused = 0;
    for (const program of bodies(count, seed)) {
        const found = outcome(alone(program.source));
        if (found === "accepted") {
            accepted += 1;
        } else if (Array.isArray(found)) {
            refused += 1;
        } else {
            failed.push(`${program.name}: ${found}`);
        }
        if (found !== "accepted" || wrong(program) === null) {
            continue;
        }
        const small = await least(program, next => {
            try {
                return wrong(next) !== null;
            } catch {
                return false;
            }
        });
        failed.push(`${program.name}: ${wrong(small)}\n${small.source}`);
    }
    assert.deepEqual(failed.slice(0, 5), [], `${failed.length} of ${count} bodies`);
    assert.ok(accepted > count / 2 && refused > count / 5, `${accepted} accepted, ${refused} refused`);
});
