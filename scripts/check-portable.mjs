// Standalone source check. Only the public package and the source inventory
// adapter are needed. Mutate a private input copy without editing the source.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Accepted, Rejected, checkSource, SourceInput, SourceProject, EvaluationLimits, ProjectLimits } from "@tsonic/host";
import { isLeft, takeLeft } from "../dist/platform/choice.js";
import { readFrontend } from "../dist/project/node.js";

const changed = process.argv[2] === "--changed";
if (process.argv.length !== (changed ? 3 : 2)) throw Error("Usage: node scripts/check-portable.mjs [--changed]");
const limits = new ProjectLimits(4096,67108864,4000000,200,512,500000000,100000,
    new EvaluationLimits(10000000,256,33554432));
const raw = readFrontend("@tsonic/host", fileURLToPath(new URL("../src", import.meta.url)), limits);
assert.ok(isLeft(raw));
const original = takeLeft(raw);
assert.equal(original.prelude(),false);
let operations = 0;
let site = null;
const inventory = createHash("sha256");
const files = original.inputs().map(unit => {
    const path = unit.key().module();
    const bytes = unit.utf8();
    inventory.update(JSON.stringify([path,bytes.length])).update(bytes);
    const external = unit.external();
    if (external) operations += external.operations().length;
    if (!changed || path !== "model/range.ts") return unit;
    assert.equal(site,null);
    assert.equal(external,null);
    const before = new TextDecoder().decode(bytes);
    const line = "return start <= length && width <= length - start;";
    assert.equal(before.split(line).length,2);
    const after = before.replace(line,"return width;");
    site = {path:unit.diagnosticPath(), start:after.indexOf("return width;")};
    return new SourceInput(unit.key(),unit.logicalPath(),unit.diagnosticPath(),new TextEncoder().encode(after));
});
assert.equal(site !== null,changed);
const result = checkSource(new SourceProject(original.root(),files,original.mappings(),limits,false));
const receipt = {baseline:inventory.digest("hex"),sources:files.length,operations,kind:result.kind()};
if (changed) {
    assert.equal(result.kind(),Rejected);
    assert.throws(()=>result.program());
    const issues=result.diagnostics();
    assert.equal(issues.count(),1);
    const issue=issues.at(0);
    const start=issue.span().start();
    assert.equal(issue.diagnosticPath(),site.path);
    assert.equal(issue.code(),"BODY02");
    assert.ok(start >= site.start && start < site.start + "return width;".length);
    console.log(JSON.stringify({...receipt,source:"model/range.ts",start,code:issue.code()}));
} else {
    if (result.kind() === Rejected) {
        const ds=result.diagnostics();
        for (let i=0;i<Math.min(ds.count(),50);i++) {
            const d=ds.at(i);
            console.error(d.diagnosticPath(),d.line()+1,d.column()+1,d.code(),d.spelling(),d.expected(),d.actual());
        }
    }
    assert.equal(result.kind(),Accepted);
    const program=result.program();
    assert.equal(program.modules().count(),files.length);
    const modules=new Set();
    for(let i=0;i<files.length;i++) modules.add(program.source(program.modules().at(i)).value().key().module());
    for(const unit of files) assert.ok(modules.has(unit.key().module()));
    const entries=program.entries();
    const names=new Set();
    for(let i=0;i<entries.count();i++) {
        const fn=program.entry(entries.at(i)).value();
        names.add(fn.name());
        const body=program.use(fn.body(),fn.context()).value();
        assert.ok(body.node().same(fn.body()));
        assert.equal(program.type(fn.callableType()).value().kind(),"Callable");
    }
    assert.ok(names.has("checkSource") && names.has("fits"));
    console.log(JSON.stringify({...receipt,declarations:program.declarations().count(),entries:entries.count()}));
}
