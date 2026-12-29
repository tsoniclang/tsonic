import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runOutput } from "../support/output.mjs";
import test from "node:test";
import * as api from "@tsonic/mojo";
import { caseApi, emit, runAll } from "../support/adapter.mjs";

const types = `
type Delivery = (error: owned<Error | null>) => void;
type Register = (resume: owned<Delivery>) => void;
type Action = () => void;
type Live = () => boolean;`;

// Neither registration signals. A failed registration cannot have a stop right.
// A successful registration stays pending until its owner closes the task.
const installer = `${types}
export function attach(register: owned<Register>, detach: owned<Action>, question: owned<Live | null>, deliver: owned<Delivery>): origins<Action, never> {
    register(move(deliver));
    return (): void => { throw new Error("retired"); };
}`;

function declaration(name, question) {
    const extra = question ? ', live: native({ keeps: true, calls: ["later", "repeated"], accepts: "native" })' : "";
    return `
attr(native({runtime:"task.suspend", thread:"program", executor:"caller", requires:"nothing",
    reenters:true, fails:true, failslater:true, failsclose:true}), {
    register: native({ keeps: false, calls: ["during"], accepts: "native" }),
    detach: native({ keeps: true, calls: ["later"], accepts: "native" })${extra}
});
declare function ${name}(register: owned<Register>, detach: owned<Action>${question ? ", live: owned<Live>" : ""}): Task<void>;
`;
}

const source = `import { attr, native } from "lang:attributes";
${types}
${declaration("pause", false)}
${declaration("pauseLive", true)}
export function questioned(): int32 {
    const job = pauseLive((finish: owned<Delivery>): void => {}, (): void => {}, (): boolean => false);
    return 4;
}
export function direct(fail: boolean): int32 {
    try {
        const job = pause(move((finish: owned<Delivery>): void => {
            if (fail) { throw new Error("sign up"); }
        }), (): void => {});
        return 1;
    } catch (e) {
        return e.message === "sign up" ? 2 : 3;
    }
}`;

test("both suspension shapes call the selected installer and preserve registration and close failures", async () => {
    const project = api.createProject(false);
    api.limitSource(project, 20, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "entry.ts", Buffer.from(source));
    api.addRoot(project, "app", "entry.ts");
    api.addModule(project, "owner", "task.ts", Buffer.from(installer));
    api.addDriver(project, "install", "owner", "task.ts", "attach");
    caseApi.installCaseDriver(project);
    const { program, issue, limit, diagnostics } = api.checkSource(project);
    assert.ok(program, JSON.stringify({ issue, limit, diagnostics }));
    const root = api.programModules(program).findIndex(row => row.instance === "app" && row.module === "entry.ts");
    const output = emit(program, root, ["direct", "questioned"]);
    assert.equal(output.failed, undefined);
    const calls = [{ call: "direct", with: [true] }, { call: "direct", with: [false] }, { call: "questioned" }];
    const [results] = await runAll([{ name: "registration and stop", output, calls }]);
    assert.deepEqual(results, [{ gives: 2 }, { gives: 3 }, { throws: "retired" }]);
});

test("case tickets coalesce marks, defer a reentrant stop and reject a stale wake", () => {
    const driver = readFileSync(new URL("../support/frames.mojo", import.meta.url), "utf8");
    const main = `${driver}

@fieldwise_init
struct Probe(CasePoll):
    var number: Int32

    def invoke(self, executor: Executor) raises Failure -> Int32:
        print("poll", self.number)
        if self.number == 1:
            wakeFrame(self.number)
            stopFrame(self.number, executor)
            print("return")
        return 0

    def end(deinit self) raises Failure:
        print("drop poll")


@fieldwise_init
struct Final(CaseEnd):
    def invoke(self, executor: Executor) raises Failure:
        print("close")

    def end(deinit self) raises Failure:
        print("drop end")


def check(executor: Executor) raises Failure:
    var first = registerFrame(Probe(1), Final(), False)
    _ = stepCase(False, executor)
    var second = registerFrame(Probe(2), Final(), False)
    wakeFrame(first)
    wakeFrame(second)
    wakeFrame(second)
    _ = stepCase(False, executor)
    if stepCase(False, executor):
        print("extra poll")
    stopFrame(second, executor)
    stopFrame(second, executor)
    wakeFrame(second)
    if stepCase(False, executor) or lastTicket():
        print("still registered")


def main():
    prepareFrames()
    try:
        var executor = Executor()
        check(executor)
        executor.close()
    except failure:
        print("unexpected failure")
    finishFrames()
`;
    assert.equal(
        runOutput([], "case-driver", main, ["../../libs/platform/mojo/src"]),
        "poll 1\nreturn\nclose\ndrop end\ndrop poll\npoll 2\nclose\ndrop end\ndrop poll\n",
    );
});
