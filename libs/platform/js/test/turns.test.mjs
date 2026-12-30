import { test } from "node:test";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { Lock, WaitSet } from "../src/native/threads.js";
import { Executor, arm, ring, watch, changed, sleep, timeNow, reserveExecutor } from "../src/native/loop.js";

test("the callback runs later on the owner and two notifications request one turn", async () => {
    const owner = new Executor();
    const bell = arm(owner);
    const trace = [];
    watch((idle, actual) => {
        assert.equal(actual, owner);
        assert.equal(idle, false);
        trace.push("turn");
        return false;
    }, owner);
    changed(owner);
    ring(bell);
    owner.close();
    assert.deepEqual(trace, []);
    await Promise.resolve();
    ring(bell);
    await Promise.resolve();
    assert.deepEqual(trace, ["turn"]);
});

test("a notification inside a callback enters the next turn without recursion", async () => {
    const owner = new Executor();
    const trace = [];
    watch(() => {
        trace.push("in");
        ring(arm(owner));
        trace.push("out");
        return trace.length < 4;
    }, owner);
    owner.close();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(trace, ["in", "out", "in", "out"]);
});

test("an earlier notification disarms the pending timer", async () => {
    const owner = new Executor();
    let count = 0;
    watch(() => {
        if (++count === 1) {
            sleep(5, true, owner);
            changed(owner);
            return true;
        }
        return false;
    }, owner);
    owner.close();
    await new Promise(resolve => setTimeout(resolve, 18));
    assert.equal(count, 2);
});

test("retirement releases the callback before the slots and detaches the bell", async () => {
    const owner = new Executor();
    const trace = [];
    reserveExecutor(null, 5, owner).publish(7, () => trace.push("retire"));
    watch(
        Object.assign(() => false, { release: () => trace.push("end") }),
        owner,
    );
    const bell = arm(owner);
    owner.close();
    assert.deepEqual(trace, []);
    await Promise.resolve();
    ring(bell);
    assert.deepEqual(trace, ["end", "retire"]);
});

test("the host timer reenters the active executor", async () => {
    const owner = new Executor();
    const ready = Promise.withResolvers();
    const start = timeNow();
    let armed = false;
    watch(() => {
        if (armed) {
            ready.resolve(timeNow());
            return false;
        }
        armed = true;
        sleep(1, true, owner);
        return true;
    }, owner);
    owner.close();
    assert.ok((await ready.promise) > start);
});

test("beforeExit retires an unsupported wait and reports unfinished main only", () => {
    const loop = new URL("../src/native/loop.js", import.meta.url);
    for (const main of [true, false]) {
        const result = spawnSync(
            process.execPath,
            [
                "--max-old-space-size=128",
                "--input-type=module",
                "-e",
                `
            import { Executor, watch, sleep, unfinished } from "${loop}";
            const owner = new Executor();
            watch(idle => {
                if (idle) {
                    if (${main}) unfinished();
                    console.log("retire");
                    return false;
                }
                sleep(-1, true, owner);
                return true;
            }, owner);
            owner.close();
        `,
            ],
            { encoding: "utf8", timeout: 3000 },
        );
        assert.ifError(result.error);
        assert.equal(result.status, main ? 13 : 0, result.stderr);
        assert.equal(result.stdout, "retire\n");
    }
});

test("a failed wait keeps its grant and each lock reuses its own grant", () => {
    const waitSet = new WaitSet();
    const lock = new Lock();
    const first = lock.enter();

    assert.throws(() => lock.enter(), /already held/);
    assert.throws(() => waitSet.wait([first], 0), /only JavaScript thread/);
    assert.throws(() => lock.enter(), /already held/);

    const other = new Lock();
    const otherGrant = other.enter();
    assert.notEqual(otherGrant, first);
    assert.equal(waitSet.wait([otherGrant], 0), false);
    assert.throws(() => lock.enter(), /already held/);
    assert.throws(() => other.enter(), /already held/);

    first.release();
    const reacquired = lock.enter();
    assert.equal(reacquired, first);
    assert.throws(() => lock.enter(), /already held/);
    assert.throws(() => other.enter(), /already held/);

    reacquired.release();
    const last = lock.enter();
    assert.equal(last, first);
    assert.throws(() => other.enter(), /already held/);

    last.release();
    otherGrant.release();

    const otherReacquired = other.enter();
    assert.equal(otherReacquired, otherGrant);
    otherReacquired.release();
});

test("a cancelled claim can be retried and an occupied slot cannot be republished", () => {
    const table = {};
    const owner = new Executor();
    const ticket = reserveExecutor(table, 7, owner);
    assert.equal(ticket.current(), null);
    assert.throws(() => reserveExecutor(table, 7, owner), /Recursive/);
    ticket.release();
    const fresh = reserveExecutor(table, 7, owner);
    const idObject = {};
    const retired = [];
    const retireCallback = executor => {
        retired.push(executor);
    };
    fresh.publish(idObject, retireCallback);
    const occupied = reserveExecutor(table, 7, owner);
    assert.equal(occupied.current(), idObject);
    let replacementRetired = 0;
    assert.throws(
        () =>
            occupied.publish({}, () => {
                replacementRetired++;
            }),
        /no longer vacant/,
    );
    occupied.release();
    const live = reserveExecutor(table, 7, owner);
    assert.equal(live.current(), idObject);
    live.release();
    owner.close();
    owner.close();
    assert.equal(retired.length, 1);
    assert.equal(retired[0], owner);
    assert.equal(replacementRetired, 0);
});
