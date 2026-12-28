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
    const slot = `attr(native({runtime:"process.slot", thread:"any", requires:"nothing", reenters:true, fails:true,
    callsThroughResult:"none", types:[{takes:"any"}]}),
    {create: native({keeps:false, calls:["during"], accepts:"passes"})});`;
    writeFileSync(join(cwd, "src/lib.ts"), `
import { attr, native } from "lang:attributes";
import { once } from "lang:ownership";
import { Shared } from "lang:sharing";
import { Sendable, Shareable } from "lang:capabilities";
${slot}
export declare function keep<T extends Sendable & Shareable>(create: owned<() => T>): Shared<T>;
${slot}
export declare function other<T extends Sendable & Shareable>(create: owned<() => T>): Shared<T>;
attr(native({runtime:"task.spawn", thread:"any", requires:"nothing", reenters:false, fails:true,
    failslater:true, failsclose:true, types:[{takes:"any"}]}),
    {job: native({keeps:true, calls:["during","later","foreign"], accepts:"native"})});
export declare function pooled<T extends Sendable>(job: owned<once<() => T> & Sendable>): Task<T>;`);
    return cwd;
}
