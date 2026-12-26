import { faultConversionRange, faultOverflow, faultShiftRange, faultZeroDivisor } from "@types/domains/operators";
import { Binary, Cast, type Expression, NumericCall } from "../tree/expression.js";
import { Try, Guard, Assign } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { CSharpFile } from "./files.js";

export function usesNumbers(tree: Tree): boolean {
    for (const method of tree.methods) {
        for (const statement of method.statements) {
            if (!is<Assign>(statement)) continue;
            const value: borrow<Expression> = statement.value;
            if (is<NumericCall>(value) && value.method.name !== "Pow") return true;
            if (is<Binary>(value) && value.exact) return true;
            if (is<Cast>(value) && value.exact) return true;
        }
    }
    return false;
}

// These are the shared fault texts. The names are private to the native runtime.
export function messages(): CSharpFile {
    return new CSharpFile("generated/Messages.cs", `namespace Tsonic.Generated;
internal static class Messages
{
    internal const string Overflow = "${faultOverflow.text}";
    internal const string ZeroDivisor = "${faultZeroDivisor.text}";
    internal const string ShiftRange = "${faultShiftRange.text}";
    internal const string ConversionRange = "${faultConversionRange.text}";
}
`);
}

export function usesFaults(tree: Tree): boolean {
    for (const method of tree.methods) {
        if (method.result.keyword === "Fault") return true;
        for (const slot of method.slots) if (slot.type.keyword === "Fault") return true;
        for (const item of method.statements) if (is<Try>(item) || is<Guard>(item)) return true;
    }
    return false;
}

export function usesObjects(tree: Tree): boolean {
    for (const method of tree.methods) {
        if (method.result.indirect) return true;
        for (const slot of method.slots) if (slot.type.indirect) return true;
    }
    return false;
}
