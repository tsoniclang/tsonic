import type { Tree } from "../tree/tree.js";
import type { Struct } from "../tree/item.js";
import { Literal, Reference, Binary, Cast, Negated, Invoke, type Expression } from "../tree/expression.js";
import type { Routine } from "../tree/routine.js";
import { Line, Return, Unreachable, If, Assign } from "../tree/statement.js";
import type { Attribute } from "../tree/attribute.js";
import { numberText } from "./numbers.js";
import { quoted } from "./words.js";

const hint =
    "[global::System.Runtime.CompilerServices.MethodImpl(global::System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]";

// Give the JIT access to the discriminator or the terminating arm.
// See the size trial in measurements.md for the assignment bound.
export function automatic(row: Routine, scalarChoice: boolean): string {
    if (row.attributes.len() !== 0 || row.outcome !== null || row.result.storage() || row.result.address) {
        return "";
    }
    if (!scalarChoice && !row.result.union) {
        return "";
    }
    if (scalarChoice) {
        for (const id of row.inputs) {
            const slot = row.slots[id];
            if (!slot.type.scalar || !slot.mode.isEmpty()) {
                return "";
            }
        }
    }
    let branches: uint32 = 0;
    // Include the scalar result store bypassed by the two direct returns.
    let assignments: uint32 = scalarChoice ? 1 : 0;
    let recursive = false;
    for (const item of row.nodes) {
        if (is<Line | Return | Unreachable>(item)) {
            continue;
        }
        if (is<If>(item)) {
            branches += 1;
            continue;
        }
        if (!is<Assign>(item)) {
            return "";
        }
        const value: borrow<Expression> = item.value;
        if (is<Invoke>(value)) {
            if (
                !scalarChoice ||
                !value.direct ||
                value.native ||
                value.callee !== null ||
                value.method !== row.method
            ) {
                return "";
            }
            recursive = true;
        } else if (scalarChoice && !is<Literal | Reference | Binary | Cast | Negated>(value)) {
            return "";
        }
        assignments += 1;
    }
    if (scalarChoice && (!recursive || assignments > 16)) {
        return "";
    }
    return branches === 1 ? hint + " " : "";
}

function notation(row: Attribute): string {
    if (row.name === "inline") {
        return hint;
    }
    let inputs: string[] = [];
    for (const argument of row.arguments) {
        const value = argument.value;
        const input = is<string>(value) ? quoted(value) : scalar(value);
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

// Attribute inputs must be C# constants. The integer significand fits in
// a double exactly. Scale by powers of two so even the last subnormal
// division is exact, then convert once to the requested width.
function scalar(value: Literal): string {
    const name = value.type.keyword;
    if (name !== "float" && name !== "double") {
        return numberText(value, null);
    }
    const single = name === "float";
    const top = single ? value.bits.word3 : value.bits.word2;
    const sign = top >= 2147483648 ? "-" : "";
    const unit: uint32 = single ? 8388608 : 1048576;
    const limit: uint32 = single ? 255 : 2047;
    const bias: uint32 = single ? 150 : 1075;
    const exponent = (top % 2147483648) / unit;
    let fraction = top % unit;
    if (exponent === limit) {
        if (fraction !== 0 || (!single && value.bits.word3 !== 0)) {
            return name + ".NaN";
        }
        return name + (sign === "" ? ".PositiveInfinity" : ".NegativeInfinity");
    }
    if (exponent !== 0) {
        fraction += unit;
    }
    const bits = single ? `${fraction}UL` : `((${fraction}UL << 32) | ${value.bits.word3}UL)`;
    const power: uint32 = exponent === 0 ? 1 : exponent;
    let amount = power < bias ? bias - power : power - bias;
    const operation = power < bias ? " / " : " * ";
    let expression = "(double)" + bits;
    while (amount >= 32) {
        expression += operation + "4294967296D";
        amount -= 32;
    }
    if (amount !== 0) {
        expression += operation + `(1UL << ${amount})`;
    }
    return `(${name})(${sign}${expression})`;
}
