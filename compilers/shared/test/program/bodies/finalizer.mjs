import assert from "node:assert/strict";
import { selection } from "./readings.mjs";

export function finalizerStorage(api) {
    for (const [exit, tail, expected] of [
        ["if (flag) { return move(a); }", "return new Job(1);", [false, true, false]],
        ["if (flag) { return move(a); } else { return move(a); }", "", [false, false, false]],
        ["if (flag) { return move(a); } else { return move(b); }", "", [false, true, true]],
        ["return move(b);", "", [false, false, false]],
    ]) {
        const source = `class Job {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop end(this: mut<Job>): void {}
        }
        export function run(flag: boolean, a: owned<Job>, b: owned<Job>): Job {
            try { ${exit} } finally { const x: int32 = 10; }
            ${tail}
        }`;
        const body = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
        const flags = body.signature.parameters.map(id => api.textBinding(body, id.position).storage.conditional);
        assert.deepEqual(flags, expected, exit);
    }
}
