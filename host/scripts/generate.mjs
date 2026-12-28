import { configuration } from "./configuration.mjs";
import { plan, detachedSource } from "./plan.mjs";
import { lower } from "./layout.mjs";
import { failureLayout } from "./failure.mjs";
import { project } from "./projection.mjs";
import { readers } from "./reader.mjs";
import { rust } from "./rust.mjs";
import { typesOf } from "./unpack.mjs";

function bitConversions(widths, target) {
    const csharp = target === "csharp";
    const lines = [csharp ? 'import { BitConverter } from "System";' : 'import { bitcast } from "std.memory";'];
    for (const bits of widths) {
        const from = bits === "32" ? "UInt32BitsToSingle" : "UInt64BitsToDouble";
        const to = bits === "32" ? "SingleToUInt32Bits" : "DoubleToUInt64Bits";
        const cast = (kind, method) => csharp ? "BitConverter." + method : "bitcast<" + kind + bits + ">";
        lines.push("", "export function floatOf" + bits + "(value: uint" + bits + "): float" + bits + " {",
            "    return " + cast("float", from) + "(value);", "}",
            "", "export function bitsOf" + bits + "(value: float" + bits + "): uint" + bits + " {",
            "    return " + cast("uint", to) + "(value);", "}");
    }
    return lines.join("\n") + "\n";
}

function document(object) {
    return JSON.stringify(object, null, 4) + "\n";
}

function packageFiles(shared, operations, options) {
    const { consumerPackage, version, provider, archives, consumers, archiveKey } = options;
    const bits = new Set();
    for (const row of operations) {
        for (const width of typesOf([[0, row]]).bits) bits.add(width);
    }
    if (bits.size) {
        for (const target of consumers) {
            shared.set("src/wire/bits." + target + ".ts", bitConversions(bits, target));
        }
        shared.set("src/wire/bits.ts", bitConversions(bits, consumers[0]).split("\n")
            .filter(line => line.startsWith("export function")).map(line =>
                line.replace("export function", "export declare function").replace(" {", ";")).join("\n") + "\n");
    }
    shared.set("package.json", document({ name: consumerPackage, version, files: ["src", "lib", "tsonic.json"] }));
    shared.set("tsonic.json", document({ name: provider, targets: consumers, archives: { [archiveKey]: archives } }));
}

export function generateSource(source, manifest, inputs) {
    const options = configuration(inputs);
    const { operations, issues, failure, resources } = plan(source, manifest, options, lower);
    const info = failureLayout(failure);
    const files = new Map(), shared = new Map();
    rust(files, operations, info, options.symbols, resources);
    const facts = project(shared, operations, info, options);
    readers(shared, operations, info, resources);
    packageFiles(shared, operations, options);
    for (const [file, source] of shared) files.set("package/" + file, source);
    return { files, shared, facts, issues, archive: options.archive, operations };
}

export function generateDetached(records, manifest, inputs) {
    if (manifest.start !== "lib.rs") throw Error("Expected the writer's library root");
    return generateSource(detachedSource(records), manifest, inputs);
}
