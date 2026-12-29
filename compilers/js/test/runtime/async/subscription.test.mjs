import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { abandon, microtask, startBackground } from "../../../dist/runtime/library.mjs";
import { suspend } from "../../../dist/runtime/suspension.mjs";

test("an early outcome cannot survive registration failure", async () => {
    const trace = [],
        original = new Error("entry");
    let late;
    const kept = name =>
        Object.assign(() => trace.push(name), {
            release() {
                trace.push("end " + name);
            },
        });
    const register = resume => {
        late = resume;
        resume(null);
        throw original;
    };
    register.release = () => {
        trace.push("end register");
        throw new Error("secondary");
    };
    assert.throws(
        () => suspend(register, kept("detach"), kept("question")),
        error => error === original,
    );
    late(null);
    await Promise.resolve();
    assert.deepEqual(trace, ["end detach", "end question", "end register"]);
});

test("the first signal wins and detach can replace a failure", async () => {
    const trace = [],
        failure = new Error("detach");
    const result = suspend(
        resume => {
            resume(null);
            resume(new Error("late"));
            trace.push("registered");
        },
        () => trace.push("detach"),
    );
    trace.push("returned");
    await result;
    assert.deepEqual(trace, ["registered", "returned", "detach"]);
    await assert.rejects(
        suspend(
            resume => resume(new Error("input")),
            () => {
                throw failure;
            },
        ),
        error => error === failure,
    );
});

test("closing before delivery and recursive close leave a second wait intact", async () => {
    let stop,
        count = 0,
        late;
    const first = suspend(
        resume => {
            late = resume;
            resume(null);
        },
        () => {
            count++;
            stop();
        },
    );
    const second = suspend(
        resume => resume(null),
        () => {
            count++;
        },
    );
    first.then(() => assert.fail("delivered after close"));
    stop = startBackground(first);
    stop();
    late(null);
    stop();
    await second;
    assert.equal(count, 2);
    const failure = new Error("close");
    const third = suspend(
        () => {},
        () => {
            throw failure;
        },
    );
    assert.throws(
        () => abandon(third, null),
        error => error === failure,
    );
    abandon(third, null);
});

test("a microtask releases its capture and joins the existing queue", async () => {
    const trace = [];
    const first = () => {
        trace.push("a");
        microtask(() => trace.push("c"));
    };
    first.release = () => trace.push("end");
    microtask(first);
    microtask(() => trace.push("b"));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(trace, ["a", "end", "b", "c"]);
});

test("idle reentry preserves the other wait until a later unreferenced turn", () => {
    const runtime = new URL("../../../dist/runtime/", import.meta.url).href;
    const result = spawnSync(
        process.execPath,
        [
            "--input-type=module",
            "-e",
            `
        import { suspend } from "${runtime}suspension.mjs";
        import { startBackground } from "${runtime}library.mjs";
        let active = true, first = true;
        const trace = [];
        suspend(() => {}, () => trace.push("last"), () => {
            if (first) {
                first = false;
                stop();
            } else if (active) {
                setTimeout(() => { trace.push("timer"); active = false; }, 10).unref();
            }
            return active;
        });
        const stop = startBackground(suspend(() => {}, () => trace.push("stop")));
        process.on("exit", () => console.log(trace.join(" ")));
    `,
        ],
        { encoding: "utf8", timeout: 3000 },
    );
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "stop timer last\n");
});
