import assert from "node:assert/strict";
import { keep } from "../../../src/subscriptions/kept.mjs";

const log = [];
function owned(run) {
    run.release = () => log.push("end");
    return keep(run);
}

const never = owned(() => assert.fail("late call"));
assert.equal(never.ended, false);
never.end();
never.end();
assert.equal(never.ended, true);
never();
assert.deepEqual(log.splice(0), ["end"]);

const receiver = {
    word: "ok",
    send: owned(function (depth) {
        if (depth) {
            this.send(depth - 1);
        } else {
            this.send.end();
        }
        log.push(depth);
        return this.word;
    }),
};
assert.equal(receiver.send(2), "ok");
assert.deepEqual(log.splice(0), [0, 1, 2, "end"]);

const fail = owned(() => {
    fail.end();
    log.push("throw");
    throw new Error("failed call");
});
assert.throws(fail, /failed call/);
assert.deepEqual(log.splice(0), ["throw", "end"]);

const bad = () => {};
bad.release = () => {
    close.end();
    throw new Error("failed release");
};
const close = keep(bad, error => log.push(error.message));
close.end();
close.end();
assert.deepEqual(log.splice(0), ["failed release"]);

const completion = Promise.withResolvers();
const both = owned(async success => {
    if (success) {
        return completion.promise;
    }
    throw new Error("async error");
});
const waiting = both(true);
const rejected = both(false);
both.end();
await assert.rejects(rejected, /async error/);
assert.deepEqual(log, []);
completion.resolve(7);
assert.equal(await waiting, 7);
assert.deepEqual(log.splice(0), ["end"]);

const plain = keep(() => 4);
assert.equal(plain(), 4);
plain.end();
