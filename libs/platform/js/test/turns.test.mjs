import { test } from "node:test";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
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
            sleep(5, true, false, owner);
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
        sleep(1, true, false, owner);
        return true;
    }, owner);
    owner.close();
    assert.ok((await ready.promise) > start);
});

test("beforeExit checks again after a later unreferenced callback", () => {
    const loop = new URL("../src/native/loop.js", import.meta.url);
    const result = spawnSync(
        process.execPath,
        [
            "--max-old-space-size=128",
            "--input-type=module",
            "-e",
            `
        import { Executor, watch, sleep } from "${loop}";
        const owner = new Executor();
        let active = true;
        const trace = [];
        watch(idle => {
            if (idle && active) {
                trace.push("hold");
                setTimeout(() => { trace.push("timer"); active = false; }, 10).unref();
            }
            if (!active) return false;
            sleep(-1, true, idle, owner);
            return true;
        }, owner);
        owner.close();
        process.on("exit", () => console.log(trace.join(" ")));
    `,
        ],
        { encoding: "utf8", timeout: 3000 },
    );
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "hold timer\n");
});
