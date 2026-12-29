import { application } from "./project.mjs";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function processApplication() {
    const cwd = mkdtempSync(join(tmpdir(), "worker "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "package.json"), '{"private":true}');
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(
        join(cwd, "src/lib.ts"),
        `
import { attr, native } from "lang:attributes";
import { once } from "lang:ownership";
import { Send } from "lang:capabilities";
attr(native({runtime:"task.spawn", thread:"any", requires:"nothing", reenters:false, fails:true,
    failslater:true, failsclose:true, types:[{takes:"any"}]}),
    {job: native({keeps:true, calls:["during","later","foreign"], accepts:"native"})});
export declare function pooled<T extends Send>(job: owned<once<() => T> & Send>): Task<T>;`,
    );
    return cwd;
}
