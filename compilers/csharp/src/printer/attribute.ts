import type { Tree } from "../tree/tree.js";
import type { Struct } from "../tree/item.js";
import { Invoke } from "../tree/expression.js";
import { type Routine, Direct } from "../tree/routine.js";
import type { Attribute } from "../tree/attribute.js";
import { numberText } from "./numbers.js";
import { quoted } from "./machine/words.js";

export function inlineHint(): string {
    return "[global::System.Runtime.CompilerServices.MethodImpl(\n        global::System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]";
}

export function methodAttributes(lines: mut<string[]>, row: Routine): void {
    for (const attribute of row.attributes) {
        if (attribute.index === null) {
            lines.push("    " + notation(attribute));
        }
    }
    if (
        row.attributes.len() !== 0 ||
        !is<Direct>(row.execution) ||
        !row.result.union ||
        row.result.storage() ||
        row.result.address ||
        row.statements.len() > 8
    ) {
        return;
    }
    for (const value of row.expressions) {
        if (is<Invoke>(value) && (!value.direct || value.native || value.method === row.method)) {
            return;
        }
    }
    lines.push("    " + inlineHint());
}

function notation(row: Attribute): string {
    if (row.name === "inline") {
        return inlineHint();
    }
    let inputs: string[] = [];
    for (const argument of row.arguments) {
        const value = argument.value;
        const input = is<string>(value) ? quoted(value) : numberText(value, null);
        inputs.push(argument.name.isEmpty() ? input : "@" + argument.name + " = " + input);
    }
    const name = row.name === "deprecated" ? "System.ObsoleteAttribute" : row.name;
    return `[global::${name}(${inputs.join(", ")})]`;
}

// A wrapper and its projection expose the selected declaration to CLR callers.
// Use the closed type or method identity, never a potentially shared source name.
export class Notices {
    readonly methods: Map<uint32, string>;
    readonly parameters: Map<string, string>;
    readonly types: Map<string, string>;

    constructor(tree: Tree, types: Struct[]) {
        let methods = new Map<uint32, string>();
        let parameters = new Map<string, string>();
        let subjects = new Map<string, string>();
        for (const method of tree.methods) {
            for (const row of method.attributes) {
                if (row.name === "inline") {
                    continue;
                }
                const index = row.index;
                if (index === null) {
                    methods.set(method.method, (methods.get(method.method) ?? "") + notation(row) + " ");
                } else {
                    const key = `${method.method}/${index}`;
                    parameters.set(key, (parameters.get(key) ?? "") + notation(row) + " ");
                }
            }
        }
        for (const type of types) {
            for (const row of type.attributes) {
                if (row.name !== "deprecated") {
                    continue;
                }
                const index = row.index;
                const key = type.type.keyword + (index === null ? "" : `.f${index}`);
                subjects.set(key, notation(row) + " ");
            }
        }
        this.methods = move(methods);
        this.parameters = move(parameters);
        this.types = move(subjects);
    }
}

export function attributes(rows: Attribute[], position: uint32 | null): string {
    let result = "";
    for (const row of rows) {
        const index = row.index;
        if (index === null ? position === null : position !== null && position === index) {
            result += notation(row) + " ";
        }
    }
    return result;
}
