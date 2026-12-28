import { test } from "node:test";

export function suspensionTests(compile, whole) {
    test("readiness and reference are library operations, outside the runtime roles", () => {
        for (const runtime of ["io.ready", "io.reference"]) {
            const native = "export declare function wait(): void;";
            const entry = 'import { wait } from "./native.ts"; export function run(): void { wait(); }';
            compile(entry, { native, named: [{ name: "wait", id: "poll", facts: { ...whole, runtime, inputs: [] } }], refused: ["IN10"] });
        }
    });

    test("suspend checks both overloads and retains a repeated owner-only Boolean question", () => {
        const register = "register: owned<(resume: owned<(error: owned<Error | null>) => void>) => void>";
        const detach = "detach: owned<() => void>";
        const query = "referenced: owned<() => boolean>";
        const entry = 'import { pause } from "./native.ts"; export function run(): void {}';
        const first = { keeps: false, calls: ["during"], accepts: "native" };
        const second = { keeps: true, calls: ["later"], accepts: "native" };
        const third = { keeps: true, calls: ["later", "repeated"], accepts: "native" };
        function check(parameters, inputs, refused = []) {
            const native = `export declare function pause(${parameters.join(", ")}): Task<void>;`;
            const facts = { ...whole, runtime: "task.suspend", thread: "program", reenters: true,
                fails: true, failslater: true, failsclose: true, inputs };
            compile(entry, { native, named: [{ name: "pause", id: "local", facts }], refused });
        }
        check([register, detach], [first, second]);
        check([register, detach, query], [first, second, third]);
        for (const type of ["owned<() => int32>", "owned<(x: int32) => boolean>", "owned<boolean>"]) {
            check([register, detach, "referenced: " + type], [first, second, third], ["EXTERNAL02"]);
        }
        for (const calls of [["later"], ["during", "repeated"], ["later", "repeated", "overlapping"]]) {
            check([register, detach, query], [first, second, { ...third, calls }], ["EXTERNAL02"]);
        }
        check([register, detach, query, query.replace("referenced", "another")],
            [first, second, third, third], ["EXTERNAL02"]);
    });
}
