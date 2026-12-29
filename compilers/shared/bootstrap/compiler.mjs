import { catalog } from "./catalog.mjs";
import { digest, pin, unpack } from "./archive.mjs";
import { loadCompiler } from "./load.mjs";
import { frontend, check, describe } from "./project.mjs";
import { runtime } from "./runtime.mjs";
import { emit, writeCompiler } from "./emit.mjs";

export async function compile(directory, temp, options = {}) {
    if (options.target && options.bootstrap !== pin.integrity) {
        throw Error("Mismatched bootstrap versions");
    }
    const compiler = await unpack(temp);
    const provider = await runtime(compiler);
    const api = await loadCompiler(compiler);
    const input = await frontend(undefined, await catalog(api, temp));
    const modules = input.spec.modules;
    if (digest(JSON.stringify(modules)) !== pin.frontendContracts) {
        throw Error("Unexpected frontend contracts");
    }
    if (options.target && digest(JSON.stringify([...modules, ...options.contracts])) !== provider.contracts) {
        throw Error("Unexpected target contracts");
    }
    const checked = await check(api, input, options);
    const summary = describe(api, checked.result);
    if (api.outcomeKind(checked.result) !== "Accepted") {
        throw Error(summary);
    }
    console.log(summary);
    const output = emit(api, checked, provider);
    console.log("Emitted", output.project.files.length, "modules", output.project.bindings.length, "required bindings");
    return writeCompiler(directory, output, provider);
}
