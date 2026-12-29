import { Type } from "./packages/signatures";

export function callback(type: Type): boolean {
    if (
        type.name === "System.Action" ||
        type.name.startsWith("System.Action\u0060") ||
        type.name.startsWith("System.Func\u0060") ||
        type.name.endsWith("Handler") ||
        type.name === "System.Comparison\u00601" ||
        type.name === "System.Delegate" ||
        type.name.startsWith("System.Predicate\u0060")
    ) {
        return true;
    }
    for (const arg of type.args) {
        if (callback(arg)) {
            return true;
        }
    }
    return false;
}

import { Spellings } from "./packages/identity";
import { Nulls } from "./packages/attributes";
import { annotated } from "./forms";
import { Item, Fact } from "./links";

export function delegate(
    type: Type,
    flags: mut<Nulls>,
    item: mut<Item>,
    slot: uint32,
    names: Spellings,
    authored: boolean,
): string {
    const name = type.name;
    const action = name === "System.Action" || name.startsWith("System.Action\u0060");
    const result = name.startsWith("System.Func\u0060");
    const predicate = name === "System.Predicate\u00601";
    const comparison = name === "System.Comparison\u00601";
    if (type.reference || !(action || result || predicate || comparison)) {
        throw new Error("No supported direct delegate signature for " + name);
    }
    // The delegate itself is a required input. Its inputs flow into Tsonic
    // and its result flows back into the library.
    flags.next();
    let args: string[] = [];
    let conversions: string[] = [];
    let returns = predicate ? "boolean" : comparison ? "int32" : "void";
    for (let i: uint32 = 0; i < type.args.len(); i += 1) {
        const arg: borrow<Type> = type.args[i];
        if (callback(arg) || arg.reference) {
            throw new Error("Nested or by-reference delegate");
        }
        const last = result && i + 1 === type.args.len();
        const form = annotated(arg, !last, flags, false, names);
        if (form.conversion === "span") {
            throw new Error("Delegate exposes borrowed storage");
        }
        if (last) {
            returns = form.text;
        } else {
            args.push(`arg${i}: ${form.text}`);
            if (comparison) {
                args.push("arg1: " + form.text);
            }
        }
        conversions.push(form.conversion);
    }
    if (!authored) {
        for (const mode of ["during", "later", "foreign", "repeated", "overlapping"]) {
            item.facts.push(new Fact("input", slot, "calls", mode, ""));
        }
        item.facts.push(new Fact("input", slot, "keeps", "yes", ""));
    }
    item.facts.push(new Fact("input", slot, "accepts", "native", ""));
    item.link.conversions.push("delegate(" + conversions.join(",") + ")");
    return "owned<(" + args.join(", ") + ") => " + returns + ">";
}
