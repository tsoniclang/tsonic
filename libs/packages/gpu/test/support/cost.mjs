// The runner holds the same GPU lock across both programs.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const operations = ["map", "zip", "multiply", "transpose", "reduce", "sum", "min", "max", "scan", "filter", "sort"];
function samples(program) {
    const output = execFileSync("./" + program, [], { encoding: "utf8", timeout: 27_000, maxBuffer: 65536 });
    const direct = ["direct-reduce", "direct-sum", "direct-min", "direct-max"];
    const names = program === "checked" ? operations.concat(direct) : operations;
    const rows = new Map(names.map(name => [name, []]));
    for (const line of output.trim().split("\n")) {
        const [name, reading, ...rest] = line.trim().split(/\s+/);
        assert(rows.has(name) && !rest.length, line);
        const duration = Number(reading);
        assert(Number.isFinite(duration) && duration > 0, line);
        rows.get(name).push(duration);
    }
    for (const [name, values] of rows) {
        assert.equal(values.length, 16, program + " " + name);
    }
    return rows;
}

const best = readings => Math.min(...readings.slice(1));
const checked = samples("checked");
const generated = samples("generated");
// GTX 1070 warm ratios and the corresponding operations in design/LLD.md.
const limits = new Map([
    ["transpose", 1.4], // 1.164 including output initialization
    ["reduce", 1.45], // 1.102 including the workspace, room checks and owned result
    ["sum", 1.45], // 1.267 with the same checked fold
    ["min", 1.45], // 1.288 with the same checked fold
    ["max", 1.45], // 1.279 with the same checked fold
    ["filter", 1.2], // 1.094 including an asynchronous checked count
    ["sort", 1.3], // 1.110 including checked comparison loads and initialized scratch
]);
const failed = [];
console.log("operation\tchecked us\tgenerated us\tratio\tlimit\tdirect sync us");
for (const name of operations) {
    const reference = best(checked.get(name));
    const result = best(generated.get(name));
    const ratio = result / reference;
    const direct = checked.get("direct-" + name);
    const limit = limits.get(name) ?? 1.1;
    console.log(
        [
            name,
            reference.toFixed(2),
            result.toFixed(2),
            ratio.toFixed(3),
            limit.toFixed(2),
            direct ? best(direct).toFixed(2) : "-",
        ].join("\t"),
    );
    if (ratio > limit) {
        failed.push(name);
    }
}
assert.deepEqual(failed, [], "Operations above their cost limits");
