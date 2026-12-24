// Rules that hold for a great number of combinations. The programs are made, not written out, and each has a twin that is right.
import assert from "node:assert/strict";
import { test } from "node:test";
import { programs as givenAway } from "./given-away.mjs";
import { programs as led } from "./led.mjs";
import { programs as results } from "./results.mjs";
import { withLibrary } from "./library.mjs";
import { programs as noOwner } from "./no-owner.mjs";
import { programs as shapes } from "./open-shapes.mjs";
import { programs as openWays } from "./open-ways.mjs";
import { agree, check, outcome } from "./outcomes.mjs";
import { programs as bodies } from "./thread-bodies.mjs";
import { programs as threads } from "./threads.mjs";
import { programs as waysIn } from "./ways-in.mjs";
import { programs as waysOut } from "./ways-out.mjs";

const alone = source => ({ source, library: true });

test("no way into an object that stays lets a loan of a local in", () => { assert.equal(check(waysIn(), alone), 1848); });
test("no container takes a loan of a local out of its function", () => { assert.equal(check(waysOut(), alone), 2295); });
test("no container takes something to another thread that belongs to one", () => { assert.equal(check(threads(), withLibrary), 3812); });
test("no method of an object for another thread does what is tied to one", () => { assert.equal(check(bodies(), withLibrary), 462); });
test("a place whose value was given away is not used before it has another one", () => { assert.equal(check(givenAway(8), alone), 1140); });
test("nothing is taken from a place that does not own it", () => { assert.equal(check(noOwner(), alone), 208); });

// These come in pairs too. With EVERY=1 a test takes all of them, which are many minutes. FROM is below EVERY and says which ones a
// run takes. A backend runs those that are accepted.
const some = usual => [Number(process.env.EVERY ?? usual), Number(process.env.FROM ?? 0)];
const instances = row => [row.generic, row.written];

test("a handler or a finalizer that only a failed release leads to counts like any other one", () => {
    const { count, accepted } = agree(led(...some(61)), (text, row) => row.native ? withLibrary(text) : alone(text), row => [row.released, row.thrown]);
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
test("a body can have several results that nobody gets", () => {
    const refused = [];
    for (const { name, text } of results(...some(61))) if (outcome(alone(text)) !== "accepted") refused.push(name);
    assert.deepEqual(refused, []);
});
