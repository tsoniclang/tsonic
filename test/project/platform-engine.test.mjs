import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";
import { nameAll } from "../../bootstrap/statements.mjs";

test("the platform engine needs exclusive transfer and a guard for shared reads", () => {
    const common = `export class Engine {
        private readonly bytes: uint8[];
        constructor(algorithm: string) { this.bytes = []; }
        copy(): Engine { return new Engine(""); }
        update(this: mut<Engine>, data: Slice<uint8>): void {}
        digest(): uint8[] { return []; }
    }`;
    function engine(guarded, sends, handle = false) {
        const p = api.createProject(false);
        api.limitSource(p, 20, 1000000, 100000, 100);
        api.limitAnalysis(p, 128, 100000000, 1000);
        api.limitEvaluation(p, 10000, 128, 100000);
        const field = guarded ? "Mutex<State>" : "State";
        const init = text => guarded ? "new Mutex<State>(" + text + ")" : text;
        const hold = guarded ? "using guard = this.state.lock();" : "";
        const value = guarded ? "guard.value" : "this.state";
        const implementation = `import { State } from "./platform"; import { Mutex } from "lang:threads";
            export class Engine {
                private readonly state: ${field};
                constructor(algorithm: string) { this.state = ${init("new State(algorithm)")}; }
                private constructor(value: owned<State>) { this.state = ${init("move(value)")}; }
                copy(): Engine { ${hold} return new Engine(${value}.snapshot()); }
                update(this: mut<Engine>, data: Slice<uint8>): void { ${hold} ${value}.append(data); }
                digest(): uint8[] { ${hold} return ${value}.bytes(); }
            }`;
        api.addModule(p, "app", "main.ts", Buffer.from('import { Engine } from "./engine"; export function run(): uint8[] { let e = new Engine("sha256"); e.update([1]); return e.copy().digest(); }'));
        api.addRoot(p, "app", "main.ts");
        api.addModule(p, "app", "engine.ts", Buffer.from(implementation));
        api.nameModule(p, "engine.ts", "engine.target.ts", "engine.target.ts");
        api.addForm(p, "app", "/engine.ts", Buffer.from(common));
        api.nameModule(p, "engine.ts", "engine.ts", "engine.ts");
        api.shareModule(p);
        const platform = `import { ImplicitlyCopyable } from "lang:capabilities"; export declare class State${handle ? " implements ImplicitlyCopyable" : ""} {
            constructor(algorithm: string);
            snapshot(): State;
            append(this: mut<State>, data: Slice<uint8>): void;
            bytes(): uint8[];
        }`;
        api.addModule(p, "app", "platform.ts", Buffer.from(platform));
        const facts = { thread: "any", fails: true, reenters: false, requires: "nothing" };
        const rows = {
            State: handle ? { category: "handle" } : { category: "owner", release: "platform", sendable: sends, shareable: false },
            "State.constructor": { ...facts, inputs: [{}] },
            "State.snapshot": { ...facts, receiver: { escapes: "no" } },
            "State.append": { ...facts, receiver: { escapes: "no", writes: ["contents", "contents"] }, inputs: [{ escapes: "no" }] },
            "State.bytes": { ...facts, receiver: { escapes: "no" } },
        };
        nameAll(api, p, { instance: "app", module: "platform.ts" }, platform,
            Object.entries(rows).map(([name, facts]) => ({ name, id: name, facts })));
        return api.checkSource(p);
    }
    const good = engine(true, true);
    assert.ok(good.program, JSON.stringify([good.issue, good.diagnostics, good.limit]));
    for (const bad of [engine(false, true), engine(true, false), engine(false, false, true)]) {
        assert.ok(bad.diagnostics.some(d => d.code === "LINK08"), JSON.stringify([bad.issue, bad.diagnostics]));
    }
});
