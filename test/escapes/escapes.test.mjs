// Rules that hold for a great number of combinations. The programs are made, not written out, and each has a twin that is right.
import assert from "node:assert/strict";
import { test } from "node:test";
import { programs as functionHolders } from "./function-holders.mjs";
import { programs as functionSlots } from "./function-slots.mjs";
import { programs as givenAway } from "./given-away.mjs";
import { programs as knownArms } from "./known-arms.mjs";
import { withLibrary } from "./library.mjs";
import { programs as noOwner } from "./no-owner.mjs";
import { programs as openTypes } from "./open-types.mjs";
import { check, compare, cover, decide } from "./outcomes.mjs";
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
test("a value of an open type keeps a loan as a class in its place does", () => { assert.equal(compare(openTypes(), alone), 1800); });
test("the first function of a slot counts, and not only the one that is stored later", () => { assert.deepEqual(cover(functionSlots(), withLibrary), [1645, 1227]); });
test("a slot of an open type, or around a function, counts by its type", () => { assert.equal(check(functionHolders(), withLibrary), 2324); });
test("a union has to be finished exactly where an arm is possible that needs it", () => { assert.deepEqual(decide(knownArms(4000), alone, ["FINISH02", "LOCAL01", "MOVE02"]), [1314, 2686]); });
