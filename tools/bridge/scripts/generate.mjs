import bridge from "../package.json" with { type: "json" };
import { configuration } from "./configuration.mjs";
import { plan, detachedSource } from "./plan.mjs";
import { lower } from "./layout.mjs";
import { failureLayout } from "./failure.mjs";
import { project } from "./projection.mjs";
import { readers } from "./reader.mjs";
import { rust } from "./rust.mjs";
import { packageModules } from "./modules.mjs";

function bitConversions(widths, target) {
    const csharp = target === "csharp";
    const lines = [];
    if (target) {
        lines.push(csharp ? 'import { BitConverter } from "System";' : 'import { bitcast } from "std.memory";');
    }
    function emit(signature, cast) {
        if (!target) {
            lines.push("export declare function " + signature + ";");
        } else {
            lines.push("", "export function " + signature + " {", "    return " + cast + "(value);", "}");
        }
    }
    for (const bits of widths) {
        const from = bits === "32" ? "UInt32BitsToSingle" : "UInt64BitsToDouble";
        const to = bits === "32" ? "SingleToUInt32Bits" : "DoubleToUInt64Bits";
        const cast = (kind, method) => (csharp ? "BitConverter." + method : "bitcast<" + kind + bits + ">");
        emit("floatOf" + bits + "(value: uint" + bits + "): float" + bits, cast("float", from));
        emit("bitsOf" + bits + "(value: float" + bits + "): uint" + bits, cast("uint", to));
    }
    return lines.join("\n") + "\n";
}

function document(object) {
    return JSON.stringify(object, null, 4) + "\n";
}

function packageFiles(shared, bits, options) {
    const { consumerPackage, version, provider, archives, consumers, archiveKey, support } = options;
    const directory = "src/" + support + "/";
    if (bits.size) {
        shared.set(directory + "bits.ts", bitConversions(bits, null));
    }
    const internal = [...shared.keys()]
        .filter(path => path.startsWith(directory) && path.endsWith(".ts"))
        .map(path => path.slice(4, -3))
        .concat(options.internal ?? [])
        .sort();
    if (bits.size) {
        for (const target of consumers) {
            shared.set(directory + "bits." + target + ".ts", bitConversions(bits, target));
        }
    }
    const dependencies = Object.fromEntries(consumers.map(target => ["@tsonic/platform-" + target, bridge.version]));
    shared.set(
        "package.json",
        document({ name: consumerPackage, version, dependencies, files: ["src", "lib", "tsonic.json"] }),
    );
    shared.set(
        "tsonic.json",
        document({ name: provider, targets: consumers, internal, archives: { [archiveKey]: archives } }),
    );
}

export function generateSource(source, manifest, inputs) {
    const options = configuration(inputs);
    const { operations, issues, failure, resources } = plan(source, manifest, options, lower);
    const info = failureLayout(failure);
    const files = new Map(),
        shared = new Map();
    rust(files, operations, info, options.symbols, resources);
    const modules = packageModules(shared, operations, options);
    const { support } = modules;
    const settings = { ...options, support };
    const facts = project(shared, operations, info, settings);
    const bits = readers(shared, operations, info, resources, modules);
    packageFiles(shared, bits, settings);
    for (const [file, source] of shared) {
        files.set("package/" + file, source);
    }
    return { files, shared, facts, issues, archive: options.archive, operations };
}

export function generateDetached(records, manifest, inputs) {
    if (manifest.start !== "lib.rs") {
        throw Error("Expected the writer's library root");
    }
    return generateSource(detachedSource(records), manifest, inputs);
}
