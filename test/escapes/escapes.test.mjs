// Rules that hold for a great number of combinations. The programs are made, not written out, and each has a twin that is right.
import assert from "node:assert/strict";
import { test } from "node:test";
import { withLibrary } from "./library.mjs";
import { check } from "./outcomes.mjs";
import { programs as bodies } from "./thread-bodies.mjs";
import { programs as threads } from "./threads.mjs";
import { programs as waysIn } from "./ways-in.mjs";
import { programs as waysOut } from "./ways-out.mjs";

const alone = source => ({ source, library: true });

test("no way into an object that stays lets a loan of a local in", () => { assert.equal(check(waysIn(), alone), 1848); });
test("no container takes a loan of a local out of its function", () => { assert.equal(check(waysOut(), alone), 2295); });
test("no container takes something to another thread that belongs to one", () => { assert.equal(check(threads(), withLibrary), 3812); });
test("no method of an object for another thread does what is tied to one", () => { assert.equal(check(bodies(), withLibrary), 434); });
