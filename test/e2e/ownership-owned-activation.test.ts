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

test("owned handoff reinitializes and mutates a transferred scalar", () => {
    const text = "const result=run();function run():int32{return relay(4);}" +
        "function relay(value:owned<int32>):int32{const first=move(value);value=first+1;inc(value);return move(value);}" +
        "function inc(value:mut<int32>):void{value+=1;}";
    assert.equal(constant(text), 6);
});

test("a bare scalar passed to an owned parameter copies before callee mutation", () => {
    const text = "const result=run();function run():int32{let input:int32=4;const changed=bump(input);return changed*10+input;}" +
        "function bump(value:owned<int32>):int32{inc(value);return value;}" +
        "function inc(value:mut<int32>):void{value+=1;}";
    assert.equal(constant(text), 54);
});

test("a transferred scalar cannot be read without reinstallation", () => {
    const text = "const result=run();function run():int32{let input:int32=4;const first=relay(move(input));return first+input;}" +
        "function relay(value:owned<int32>):int32{return move(value);}";
    const result = check(text + good);
    assert.equal(result.kind(), Rejected);
    assert.throws(() => result.program());
    const errors = result.diagnostics();
    assert.equal(errors.count(), 1);
    assert.equal(errors.at(0).code(), "LOCAL01");
});

test("an owned formal copies caller storage and mut forwarding changes only the activation", () => {
    const text = "const result=run();function run():int32{let input:int32=4;" +
        "const changed=forward(input);return changed*100+input;}" +
        "function forward(value:owned<int32>):int32{first(value);first(value);return value;}" +
        "function first(value:mut<int32>):void{second(value);}" +
        "function second(value:mut<int32>):void{value+=1;}";
    assert.equal(constant(text), 604);
});

test("an owned formal moved in branches and loop iterations is reinstalled after each RHS", () => {
    const branch = "const result=branch();function branch():int32{return choose(2,true)*10+choose(2,false);}" +
        "function choose(value:owned<int32>,flag:boolean):int32{" +
        "if(flag){value=move(value)+1;}else{value=move(value)+3;}return value;}";
    assert.equal(constant(branch), 35);
    const loop = "const result=cycle();function cycle():int32{return repeat(1);}" +
        "function repeat(value:owned<int32>):int32{let total=0;" +
        "for(let index=0;index<3;index+=1){value=move(value)+2;total=total+value;}" +
        "return value*100+total;}";
    assert.equal(constant(loop), 715);
});

test("owned activation reinstallation and forwarding preserve all four exact budget frontiers", () => {
    const text = "const answer=bump(2);function bump(input:owned<int32>):int32{" +
        "const initial=move(input);input=initial+1;increment(input);return move(input);}" +
        "function increment(input:mut<int32>):void{input+=1;}" + good;
    const run = (work: number, steps: number, frames: number, bytes: number) =>
        check(text, new ProjectLimits(1, text.length, 300, 100, 100, work, 100, new EvaluationLimits(steps, frames, bytes)));
    const reader = observe(run(283, 26, 8, 1584).program());
    assert.equal(reader.use(reader.item(0)).constant().low(), 4);
    const limits = [["work", 283], ["evaluationSteps", 26], ["evaluationFrames", 8], ["evaluationBytes", 1584]] as const;
    for (const [name, limit] of limits) {
        for (let cut = 0; cut < limit; cut += 1) {
            const result = run(name === "work" ? cut : 283, name === "evaluationSteps" ? cut : 26,
                name === "evaluationFrames" ? cut : 8, name === "evaluationBytes" ? cut : 1584);
            assert.equal(result.kind(), Limited, name + " " + cut);
            assert.equal(result.limit().dimension(), name);
            assert.equal(result.limit().ceiling(), cut);
            assert.throws(() => result.program());
        }
    }
});
