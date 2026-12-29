import assert from "node:assert/strict";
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
