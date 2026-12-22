// Optional public-client preloader for reproducing source cases on another
// compiler. Keep the actual constructors, result, resource limits and bytes.
import { checkSource as check } from "../reader/client.mjs";
import { registerHooks } from "node:module";
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
export * from "../reader/client.mjs";

const directory = process.env.TSONIC_SOURCE_CASES;
if (directory) {
    mkdirSync(directory,{recursive:true});
    // JavaScript admission includes malformed objects and accessors that
    // must never be read. Only record the typed and well-formed clients.
    const e2e = new URL("../e2e/",import.meta.url).href;
    const clients = new Set(["limit-client.mjs","traversal.test.mjs","../fixtures/consumer.ts"].map(name=>new URL(name,import.meta.url).href));
    registerHooks({
        resolve(specifier, context, next) {
            if (specifier==="../reader/client.mjs" && (context.parentURL?.startsWith(e2e) || clients.has(context.parentURL))) {
                return {url:import.meta.url,shortCircuit:true};
            }
            return next(specifier,context);
        },
    });
}
const seen = new Set();
const key = id => [id.packageInstance(),id.module()];
const external = contract => contract && ({
    key:key(contract.key()), revision:contract.revision(), text:contract.text(),
    operations:contract.operations().map(op=>({
        start:op.start(), failure:op.failure(), affinity:op.affinity(), reentrant:op.reentrant(), obligation:op.obligation(),
        parameters:op.parameters().map(p=>({
            normalWrite:p.normalWrite(),failureWrite:p.failureWrite(),retained:p.retained(),callback:p.callback(),
            condition:p.condition(),obligation:p.obligation(),
        })),
    })),
});

export function checkSource(project) {
    const result=check(project);
    if (!directory) return result;
    const limits=project.limits();
    const evaluation=limits.evaluation();
    const data={
        roots:project.root().keys().map(key), application:project.root().isApplication(), prelude:project.prelude(),
        inputs:project.inputs().map(unit=>({
            key:key(unit.key()),logical:unit.logicalPath(),path:unit.diagnosticPath(),
            bytes:Buffer.from(unit.utf8()).toString("base64"),external:external(unit.external()),
        })),
        mappings:project.mappings().map(m=>[m.packageInstance(),m.specifier(),key(m.destination())]),
        limits:[limits.modules(),limits.bytes(),limits.nodes(),limits.diagnostics(),limits.depth(),limits.work(),
            limits.instances(),evaluation.steps(),evaluation.frames(),evaluation.bytes()],
    };
    const row=JSON.stringify(data);
    const id=createHash("sha256").update(row).digest("hex");
    if (!seen.has(id)) {
        seen.add(id);
        appendFileSync(join(directory,process.pid+"-"+id.slice(0,2)+".jsonl"),row+"\n");
    }
    return result;
}
