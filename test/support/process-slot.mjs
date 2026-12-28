import { application } from "./project.mjs";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function processApplication() {
    const cwd = mkdtempSync(join(tmpdir(), "process slot "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "package.json"), '{"private":true}');
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    const slot = {requires: "nothing", reenters: true, fails: true, callsThroughResult: "none", types: [{takes: "any"}],
        inputs: [{keeps: false, calls: ["during"], accepts: "passes"}], thread: "any", runtime: "process.slot"};
    const pooled = {requires: "nothing", reenters: false, fails: true, failslater: true, failsclose: true, thread: "any", runtime: "task.spawn", types: [{takes: "any"}],
        inputs: [{keeps: true, calls: ["during", "later", "foreign"], accepts: "native"}]};
    writeFileSync(join(cwd, "src/lib.rules.json"), JSON.stringify({keep: slot, other: slot, pooled}));
    writeFileSync(join(cwd, "src/lib.ts"), `
import { once } from "lang:ownership";
import { Shared } from "lang:sharing";
import { Sendable, Shareable } from "lang:capabilities";
export declare function keep<T extends Sendable & Shareable>(create: owned<() => T>): Shared<T>;
export declare function other<T extends Sendable & Shareable>(create: owned<() => T>): Shared<T>;
export declare function pooled<T extends Sendable>(job: owned<once<() => T> & Sendable>): Task<T>;`);
    return cwd;
}
