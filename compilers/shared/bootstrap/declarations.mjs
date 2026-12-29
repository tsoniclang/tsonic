// 0.2.0 needs explicit imports. Both forms use the same declarations and
// effects. Each operation starts at a UTF-16 offset in its own module text.
export function declarations(platform, seed = true) {
    const modules = [];
    function begin(source, revision, types, reference, header) {
        let text = "";
        if (seed) {
            text += "import type { " + types + ' } from "tsonic/core";\n';
            if (reference) {
                text += 'import { reference } from "tsonic/core";\n';
            }
        }
        modules.push({ source, revision, text: text + header, operations: [] });
    }
    function forward(types, operations, errors) {
        const module = modules.at(-1);
        const core = seed ? ' from "tsonic/core"' : "";
        const resources = seed ? ' from "tsonic/resources"' : "";
        // Keep the pinned host's local name. Only the current compiler resolves Copy.
        if (!seed) {
            types = types.replace(/\bImplicitlyCopyable\b/, "Copy as ImplicitlyCopyable");
        }
        module.text +=
            "export type { " +
            types +
            " }" +
            core +
            ";\n" +
            "export { " +
            operations +
            " }" +
            core +
            ";\n" +
            "export { " +
            errors +
            " }" +
            resources +
            ";\n";
    }
    function operation(declaration, inputs, mayFail) {
        const module = modules.at(-1);
        const parameters = [];
        inputs((writes, retained) => {
            parameters.push({
                normalWrite: writes ? "Contents" : "None",
                failureWrite: "None",
                retained,
                callback: "Never",
                condition: "None",
                obligation: null,
            });
        });
        module.operations.push({
            start: module.text.length,
            parameters,
            failure: mayFail ? "MayFail" : "Never",
            affinity: "Independent",
            reentrant: false,
            obligation: null,
        });
        module.text += declaration + "\n";
    }
    platform(begin, operation, forward);
    return modules;
}
