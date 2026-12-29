import assert from "node:assert/strict";
import { test } from "node:test";
import { limitsOf } from "../fixtures/project.ts";
import { unitOf } from "../fixtures/unit.ts";
import { Catalog, Counter, Reports, budgetWork, parseModule } from "../owners/client.mjs";

function body(statement: string) {
    return "function run():void{" + statement + ";}";
}
function group(n: number, value: string) {
    return "(".repeat(n) + value + ")".repeat(n);
}

const nested: Record<string, (n: number) => string> = {
    applications: n => "type T=" + "Box<".repeat(n) + "int32" + ">".repeat(n) + ";",
    groups: n => "type T=" + group(n, "int32") + ";",
    signatures: n => "type T=" + "(x:T)=>".repeat(n) + "int32;",
    arrows: n => body("value=>".repeat(n) + "value"),
    blockArrows: n => body("value=>{return ".repeat(n >> 1) + (n % 2 ? "value=>" : "") + "value" + ";}".repeat(n >> 1)),
    conditionals: n => body("if(x)".repeat(n) + "return"),
    while: n => body("while(x)".repeat(n) + "return"),
    for: n => body("for(;;)".repeat(n) + "return"),
    expressions: n => body(group(n, "x")),
    blocks: n => body("{".repeat(n) + "x;" + "}".repeat(n) + "return"),
    indices: n => body("x[".repeat(n) + "x" + "]".repeat(n)),
    mixed: n => body("if(x)".repeat(32) + "x=>{return ".repeat(16) + group(n - 64, "x") + ";}".repeat(16)),
};

test("written nesting is bounded even when a project requests the largest budget", () => {
    for (const [name, make] of Object.entries(nested)) {
        for (const depth of [127, 128, 129, 8_000, 16_000]) {
            const reports = new Reports(limitsOf({ depth: 0xffff_ffff }), new Counter(budgetWork, 0xffff_ffff));
            const file = parseModule(unitOf(make(depth)), reports);
            assert.equal(reports.hasErrors(), false, name);
            if (depth <= 128) {
                assert.ok(file?.complete(), name);
                continue;
            }
            assert.equal(file, null, name);
            const cut = reports.limit(new Catalog());
            assert.deepEqual(
                [cut.usage.dimension.name, cut.usage.used, cut.requested, cut.usage.ceiling],
                ["depth", 128, 1n, 128],
                name,
            );
            assert.ok(cut.charge.extent(0), name);
        }
    }
});
