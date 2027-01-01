// Source handles, LLD 06 §8. Only the tool can establish the ABI.
// Capability and call guarantees belong to the separate source binding.
import { DocFunction, DocInput, DocStruct } from "./document";
import { floats, Omission, wholeNumbers } from "./forms";
import { freeName, has } from "./homes";
import { Overload } from "./overloads";

export class SourceHandle implements Copy {
    readonly argumentsText: string;
    readonly count: uint32;
    readonly identity: boolean;

    constructor(argumentsText: string, count: uint32, identity: boolean) {
        this.argumentsText = argumentsText;
        this.count = count;
        this.identity = identity;
    }
}

export function sourceHandle(row: DocStruct): SourceHandle | null {
    if (!row.implicitCopy || !row.movable || !row.deinitable) {
        return null;
    }
    let names: string[] = [];
    for (const parameter of row.parameters) {
        if (parameter.path !== "/std/traits/movable/Movable" || parameter.given || parameter.inferred) {
            return null;
        }
        names.push(freeName(parameter.name));
    }
    const argumentsText = names.len() === 0 ? "" : `<${names.join(", ")}>`;
    return new SourceHandle(argumentsText, names.len(), row.identifiable);
}

// Type parameters have no global path. Never let a local type with the same
// spelling as a builtin become evidence for a scalar in a binding.
function named(row: DocStruct, handle: SourceHandle, name: string, path: string): string | null {
    if (path.isEmpty()) {
        if (name === "Self") {
            return freeName(row.name) + handle.argumentsText;
        }
        for (const parameter of row.parameters) {
            if (name === parameter.name || name === `Self.${parameter.name}`) {
                return freeName(parameter.name);
            }
        }
    }
    if (path === "/std/builtin/bool/Bool" && name === "Bool") {
        return "boolean";
    }
    if ((has(wholeNumbers, name) || has(floats, name)) && path === `/std/simd/#${name.toLowercase()}`) {
        return name.toLowercase();
    }
    return null;
}

function input(row: DocStruct, handle: SourceHandle, method: DocFunction, position: uint32): string | null {
    const value: borrow<DocInput> = method.inputs[position];
    if (!value.positional()) {
        return null;
    }
    const type = named(row, handle, value.type, value.path);
    if (type === null) {
        return null;
    }
    if (value.convention === "imm") {
        return type;
    }
    if (value.convention === "var" || value.convention === "deinit") {
        return `owned<${type}>`;
    }
    return null;
}

function output(row: DocStruct, handle: SourceHandle, method: DocFunction): string | null {
    if (method.name === "__init__") {
        return method.fixed && method.result === "Self" ? "" : null;
    }
    if (method.result.isEmpty()) {
        return ": void";
    }
    const afterRef = method.result.after(method.result.start(), "ref[self] ");
    const byReference = afterRef !== null && method.result.startsWith("ref[self] ");
    const result = byReference ? method.result.slice(afterRef ?? method.result.start()) : method.result;
    // The tool cannot tell whether an owner of an unconstrained T is independent
    // of a loan into the receiver. Only an authored binding gives that contract.
    if (!byReference && method.resultPath.isEmpty() && result !== "Self") {
        return null;
    }
    const type = named(row, handle, result, method.resultPath);
    if (type === null || (byReference && method.fixed)) {
        return null;
    }
    return byReference ? `: borrow<${type}, this>` : `: ${type}`;
}

export function sourceMember(row: DocStruct, handle: SourceHandle, method: DocFunction): Overload | Omission {
    if (method.waits || method.parameters.len() !== 0 || method.signature.contains(" where ")) {
        return new Omission("the signature needs an additional bound or a task", false);
    }
    if (!method.fixed) {
        if (
            method.inputs.len() === 0 ||
            method.inputs[0].type !== "Self" ||
            method.inputs[0].name !== "self" ||
            method.inputs[0].convention !== "imm"
        ) {
            return new Omission("the receiver is not a shared access to this handle", false);
        }
    }
    let words: string[] = [];
    let conversions: string[] = [];
    if (!method.fixed) {
        conversions.push("");
    }
    for (let i: uint32 = method.fixed ? 0 : 1; i < method.inputs.len(); i += 1) {
        const type = input(row, handle, method, i);
        if (type === null) {
            return new Omission("an input has no matching handle ABI", false);
        }
        words.push(`${freeName(method.inputs[i].name)}: ${type}`);
        conversions.push("");
    }
    const result = output(row, handle, method);
    if (result === null) {
        return new Omission("the result type or its origin has no matching handle ABI", false);
    }
    conversions.push("");
    return new Overload(`(${words.join(", ")})${result}`, "handle", move(conversions), [], false);
}
