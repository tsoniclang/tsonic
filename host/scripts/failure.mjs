import { readFileSync } from "node:fs";
import * as api from "../dist/index.js";
import { checkedGraph } from "./plan.mjs";

function failureProgram(source) {
    const project = api.createProject(false);
    api.limitSource(project, 2, 250000, 100000, 64);
    api.limitAnalysis(project, 1000, 4000000, 1000);
    api.limitEvaluation(project, 100000, 100, 500000);
    api.addModule(project, "common", "failure.ts", source);
    api.addRoot(project, "common", "failure.ts");
    const result = api.checkSource(project);
    if (!result.program) throw Error("Cannot check common failure definition " + JSON.stringify(result.diagnostics));
    return result.program;
}

export function failureLayout(file = new URL("../../common/src/failure.ts", import.meta.url)) {
    const program = failureProgram(readFileSync(file));
    const root = api.checkedOperations(program).find(item => item.name === "failureText");
    if (!root || root.inputs.length !== 1) throw Error("Missing checked HostFailure projection");
    const shape = checkedGraph(program)(root.inputs[0].type, "HostFailure");
    const [kind, code] = shape.parts;
    if (shape.parts.length !== 2 || kind.name !== "kind" || code.name !== "nativeCode" ||
        kind.shape.family !== "union" || code.shape.family !== "union") throw Error("Invalid HostFailure fields");
    const names = kind.shape.parts.map(({ shape: choice }) => {
        if (choice.family !== "nominal" || choice.parts.length !== 0 || !/^[\p{ID_Start}_]\p{ID_Continue}*$/u.test(choice.label)) {
            throw Error("Invalid failure kind " + choice.label);
        }
        return choice.label;
    });
    if (new Set(names).size !== names.length) throw Error("Ambiguous failure kind");
    const cases = code.shape.parts.map(part => part.shape.family);
    if (cases.length !== 3 || !["int32", "string", "null"].every(family => cases.includes(family))) {
        throw Error("Incompatible native code domain");
    }
    return { names, absent: cases.indexOf("null"), text: cases.indexOf("string"), number: cases.indexOf("int32") };
}
