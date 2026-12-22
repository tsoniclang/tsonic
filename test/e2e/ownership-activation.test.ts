import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, EvaluationLimits, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function accepted(text: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text.slice(0, 130));
    return result.program();
}

function constant(text: string) {
    const { use, item } = observe(accepted(text));
    return use(item(0)).constant().low();
}

test("comptime moves a scalar local across loop rounds and returns it", () => {
    const text = "const out=run();function run():int32{let value:int32=1;" +
        "for(let round=0;round<4;round+=1){value=move(value)+1;}return move(value);}";
    assert.equal(constant(text), 5);
});

test("comptime rejects moving a runtime local out of the enclosing activation", () => {
    const text = "function run():int32{let value:int32=1;return comptime(move(value));}";
    const result = check(text + good);
    assert.equal(result.kind(), Rejected);
    assert.throws(() => result.program());
    const errors = result.diagnostics();
    assert.equal(errors.count(), 1);
    assert.equal(errors.at(0).code(), "CONST03");
});

test("scalar moves and reinstalls honor exact evaluation and access work", () => {
    const text = "const out=run();function run():int32{let value:int32=1;value=move(value)+1;return move(value);}" + good;
    const run = (work: number, steps: number, frames: number, bytes: number) =>
        check(text, new ProjectLimits(1, text.length, 300, 100, 100, work, 100, new EvaluationLimits(steps, frames, bytes)));
    const program = run(165, 15, 7, 928).program();
    const reader = observe(program);
    assert.equal(reader.use(reader.item(0)).constant().low(), 2);
    const limits = [["work", 165], ["evaluationSteps", 15], ["evaluationFrames", 7], ["evaluationBytes", 928]] as const;
    for (const [name, limit] of limits) {
        for (let cut = 0; cut < limit; cut += 1) {
            const result = run(name === "work" ? cut : 165, name === "evaluationSteps" ? cut : 15,
                name === "evaluationFrames" ? cut : 7, name === "evaluationBytes" ? cut : 928);
            assert.equal(result.kind(), Limited, name + " " + cut);
            assert.equal(result.limit().dimension(), name);
            assert.equal(result.limit().ceiling(), cut);
            assert.throws(() => result.program());
        }
    }
});
