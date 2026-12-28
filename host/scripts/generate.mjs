import { plan } from "./plan.mjs";
import { lower } from "./layout.mjs";
import { failureLayout } from "./failure.mjs";
import { project } from "./projection.mjs";
import { readers } from "./reader.mjs";
import { rust } from "./rust.mjs";

function bitConversions(rows, target) {
    const widths = [32, 64].filter(bits => rows.some(row => row.result.kind === "float" + bits));
    if (!widths.length) return null;
    const csharp = target === "csharp";
    const lines = [csharp ? 'import { BitConverter } from "System";' : 'import { bitcast } from "std.memory";'];
    for (const bits of widths) {
        const method = bits === 32 ? "UInt32BitsToSingle" : "UInt64BitsToDouble";
        const call = csharp ? "BitConverter." + method : "bitcast<float" + bits + ">";
        lines.push("", "export function floatOf" + bits + "(value: uint" + bits + "): float" + bits + " {",
            "    return " + call + "(value);", "}");
    }
    return lines.join("\n") + "\n";
}

function stage(shared, rows, target) {
    const files = new Map(shared);
    const bits = bitConversions(rows, target);
    if (bits !== null) files.set("src/host/wire/bits.ts", bits);
    return files;
}

export function generateHost(program, manifest, options = {}) {
    const { operations, issues, local } = plan(program, manifest, options, lower);
    const info = failureLayout(options.failure);
    const files = new Map(), shared = new Map();
    rust(files, operations, info);
    const facts = project(shared, operations, info, options);
    readers(shared, operations, info);
    const consumers = new Map();
    for (const name of ["csharp", "mojo"]) {
        const staged = stage(shared, operations, name);
        consumers.set(name, staged);
        for (const [file, source] of staged) files.set(name + "/" + file, source);
    }
    return { files, consumers, facts, issues, local, operations };
}
