import { identity, platformFiles } from "../platform/files.mjs";
import { declaredFunctions, emitted, prepared, providers, position, write } from "../project.mjs";
import { formats } from "@tsonic/host/build";

function verify(evidence, reviewed) {
    if (
        evidence.inert !== true ||
        evidence.profile !== "Node" ||
        evidence.node !== process.version ||
        evidence.platform !== process.platform ||
        evidence.arch !== process.arch ||
        evidence.artifact !== reviewed.artifact ||
        evidence.dependencyClosure !== reviewed.dependencyClosure ||
        evidence.importOnlyRun !==
            [process.version, process.platform, process.arch, reviewed.dependencyClosure].join("/")
    ) {
        throw new Error("Missing matching Node provider verification");
    }
}

// Every external function of the assembly gets the function of the platform with its name, and no function is left over.
function linkPlatform(api, options, request, evidence) {
    const unused = new Set(Object.keys(evidence.symbols));
    for (const { id, name, arity } of providers(api, request)) {
        if (!unused.delete(name)) {
            throw new Error("Unknown or duplicate platform operation " + name);
        }
        if (evidence.symbols[name] !== arity) {
            throw new Error("Wrong Node calling convention for " + name);
        }
        api.linkFunction(options, id, "native", api.libraryExport("./platform.mjs", "named", name));
    }
    return unused;
}

// Emits the compiler with its platform. `declarations` are the modules with external functions, and `interfaces` are the
// modules whose exported functions JavaScript calls.
export async function generate(api, assembly, { declarations, interfaces }, { directory, evidence }, destination) {
    const reviewed = identity(declarations);
    const files = await platformFiles(directory);
    verify(evidence, reviewed);
    const choices = api.createChoices(),
        options = api.createOptions(false);
    const roots = interfaces.map(([instance, module]) => position(api, assembly, instance, module));
    for (const [entry, { root }] of api.programEntries(assembly.program).entries()) {
        if (roots.includes(root)) {
            api.selectEntry(choices, entry);
        }
    }
    const request = prepared(api, assembly, choices);
    const unused = linkPlatform(api, options, request, evidence);
    // The frontend alone does not use the functions on text.
    if (interfaces.length === 1) {
        for (const name of declaredFunctions(formats().text)) {
            unused.delete(name);
        }
    }
    if (unused.size !== 0) {
        throw new Error("Unexpected platform exports " + [...unused].join(", "));
    }
    const project = emitted(api, request, options);
    await write(destination, project, { extra: files });
    console.log("Emitted", project.files.length, "modules", project.bindings.length, "required bindings");
}
