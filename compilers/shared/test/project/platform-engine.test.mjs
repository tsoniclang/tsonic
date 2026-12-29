import assert from "node:assert/strict";
import { test } from "node:test";
import { inlineDeclarations } from "../program/build.mjs";
import * as api from "@tsonic/host";

test("the platform engine needs both transfer and sharing promises", () => {
    const common = `export class Engine {
        private readonly bytes: uint8[];
        constructor(algorithm: string) { this.bytes = []; }
        copy(): Engine { return new Engine(""); }
        update(this: mut<Engine>, data: Slice<uint8>): void {}
        digest(): uint8[] { return []; }
    }`;
    function engine(shares, sends, handle = false, claims = "") {
        const p = api.createProject(false);
        api.limitSource(p, 20, 1000000, 100000, 100);
        api.limitAnalysis(p, 128, 100000000, 1000);
        api.limitEvaluation(p, 10000, 128, 100000);
        const implementation = `import { State } from "./platform";
            import { Unsafe } from "lang:unsafe"; import { Send, Sync } from "lang:capabilities";
            export class Engine ${claims} {
                private state: State;
                constructor(algorithm: string) { this.state = new State(algorithm); }
                private constructor(value: owned<State>) { this.state = move(value); }
                copy(): Engine { return new Engine(this.state.snapshot()); }
                update(this: mut<Engine>, data: Slice<uint8>): void { this.state.append(data); }
                digest(): uint8[] { return this.state.bytes(); }
            }`;
        api.addModule(
            p,
            "app",
            "main.ts",
            Buffer.from(
                'import { Engine } from "./engine"; export function run(): uint8[] { let e = new Engine("sha256"); e.update([1]); return e.copy().digest(); }',
            ),
        );
        api.addRoot(p, "app", "main.ts");
        api.addModule(p, "app", "engine.ts", Buffer.from(implementation));
        api.nameModule(p, "engine.ts", "engine.target.ts", "engine.target.ts");
        api.addForm(p, "app", "/engine.ts", Buffer.from(common));
        api.nameModule(p, "engine.ts", "engine.ts", "engine.ts");
        api.shareModule(p);
        const promises = handle ? ["Copy"] : [...(sends ? ["Unsafe<Send>"] : []), ...(shares ? ["Unsafe<Sync>"] : [])];
        const platform = `import { Copy, Send, Sync } from "lang:capabilities";
            import { Unsafe } from "lang:unsafe";
            export declare class State${promises.length ? " implements " + promises.join(", ") : ""} {
            constructor(algorithm: string);
            snapshot(): State;
            append(this: mut<State>, data: Slice<uint8>): void;
            bytes(): uint8[];
        }`;
        const facts = { thread: "any", fails: true, reenters: false, requires: "nothing" };
        const rows = {
            State: handle ? { category: "handle" } : { category: "owner", release: "platform" },
            "State.constructor": { ...facts, inputs: [{}] },
            "State.snapshot": { ...facts, receiver: { escapes: "no" } },
            "State.append": {
                ...facts,
                receiver: { escapes: "no", writes: ["contents", "contents"] },
                inputs: [{ escapes: "no" }],
            },
            "State.bytes": { ...facts, receiver: { escapes: "no" } },
        };
        const descriptions = Object.entries(rows).map(([name, facts]) => ({ name, facts }));
        api.addModule(p, "app", "platform.ts", Buffer.from(inlineDeclarations(platform, descriptions)));
        return api.checkSource(p);
    }
    const good = engine(true, true);
    assert.ok(good.assembly?.program, JSON.stringify([good.issue, good.diagnostics, good.limit]));
    const trusted = engine(false, false, false, "implements Unsafe<Send>, Unsafe<Sync>");
    assert.ok(trusted.assembly?.program, JSON.stringify([trusted.issue, trusted.diagnostics, trusted.limit]));
    for (const capability of ["Send", "Sync"]) {
        const partial = engine(false, false, false, `implements Unsafe<${capability}>`);
        assert.ok(
            partial.diagnostics.some(d => d.code === "LINK08"),
            JSON.stringify(partial.diagnostics),
        );
        const checked = engine(false, false, false, `implements ${capability}`);
        assert.ok(
            checked.diagnostics.some(d => d.code === "CAP03"),
            JSON.stringify(checked.diagnostics),
        );
    }
    for (const bad of [engine(false, true), engine(true, false), engine(false, false, true)]) {
        assert.ok(
            bad.diagnostics.some(d => d.code === "LINK08"),
            JSON.stringify([bad.issue, bad.diagnostics]),
        );
    }
});

test("LINK08 compares the promises available for legal generic arguments", () => {
    function pair(bound, claim) {
        const p = api.createProject(false);
        api.limitSource(p, 20, 1000000, 100000, 100);
        api.limitAnalysis(p, 128, 100000000, 1000);
        api.limitEvaluation(p, 10000, 128, 100000);
        const box = claims => `import { Unsafe } from "lang:unsafe"; import { Send, Sync } from "lang:capabilities";
            export class Box<T${bound}> ${claims} { value:T; constructor(x:owned<T>) { this.value=move(x); } }`;
        api.addModule(
            p,
            "app",
            "main.ts",
            Buffer.from('import { Box } from "./box"; export function run(x:Box<int32>):void {}'),
        );
        api.addRoot(p, "app", "main.ts");
        api.addModule(p, "app", "box.ts", Buffer.from(box(claim)));
        api.nameModule(p, "box.ts", "box.target.ts", "box.target.ts");
        api.addForm(p, "app", "/box.ts", Buffer.from(box(bound ? "implements Send" : "")));
        api.nameModule(p, "box.ts", "box.ts", "box.ts");
        api.shareModule(p);
        return api.checkSource(p);
    }
    const same = pair(" extends Send", "implements Unsafe<Send>");
    const inferred = pair("", "implements Unsafe<Send, Send<T>>");
    assert.ok(inferred.assembly?.program, JSON.stringify([inferred.issue, inferred.diagnostics, inferred.limit]));
    const opposite = pair("", "implements Unsafe<Send, Sync<T>>");
    assert.ok(
        opposite.diagnostics.some(d => d.code === "LINK08"),
        JSON.stringify(opposite.diagnostics),
    );
    assert.ok(same.assembly?.program, JSON.stringify([same.issue, same.diagnostics, same.limit]));
    const mismatch = pair("", "implements Unsafe<Send>");
    assert.ok(
        mismatch.diagnostics.some(d => d.code === "LINK08"),
        JSON.stringify(mismatch.diagnostics),
    );
});

test("a handle in a shared class needs its own sharing promise", () => {
    for (const [claim, accepted] of [
        ["Unsafe<Send>", false],
        ["Unsafe<Sync>", true],
    ]) {
        const p = api.createProject(false);
        api.limitSource(p, 20, 1000000, 100000, 100);
        api.limitAnalysis(p, 128, 100000000, 1000);
        api.limitEvaluation(p, 10000, 128, 100000);
        const source = `import { Unsafe } from "lang:unsafe";
            import { Send, Sync, Copy } from "lang:capabilities";
            import { attr, native } from "lang:attributes";
            attr(native({ category: "handle" }));
            export declare class Handle implements Copy, ${claim} {}`;
        const main = `import { Handle } from "./platform"; import { Sync } from "lang:capabilities";
            export class Box implements Sync {
                readonly value: Handle;
                constructor(value: Handle) { this.value = value; }
            }`;
        api.addModule(p, "app", "main.ts", Buffer.from(main));
        api.addRoot(p, "app", "main.ts");
        api.addModule(p, "app", "platform.ts", Buffer.from(source));
        const result = api.checkSource(p);
        const details = JSON.stringify([result.issue, result.diagnostics, result.limit]);
        if (accepted) {
            assert.ok(result.assembly?.program, details);
        } else {
            assert.deepEqual(
                result.diagnostics.map(d => d.code),
                ["CAP03"],
                details,
            );
        }
    }
});
