import { Unknown, Required } from "@source/conditions";
import { base } from "./interfaces";
import { Assembly } from "./packages/assemblies";
import { Type } from "./packages/signatures";
import { Item, type Link } from "./links";

function ordinary(type: Type): boolean {
    const name = type.name;
    if (
        type.reference ||
        name === "*" ||
        name === "System.IntPtr" ||
        name === "System.UIntPtr" ||
        name === "System.Span\u00601" ||
        name === "System.ReadOnlySpan\u00601"
    ) {
        return false;
    }
    for (const arg of type.args) {
        if (!ordinary(arg)) {
            return false;
        }
    }
    return true;
}

function uncheckedOwner(owner: string): boolean {
    return (
        owner === "System.Runtime.CompilerServices.Unsafe" ||
        owner === "System.Reflection.Pointer" ||
        owner === "System.Runtime.InteropServices.Marshal" ||
        owner === "System.Runtime.InteropServices.MemoryMarshal" ||
        owner === "System.Runtime.InteropServices.NativeMemory" ||
        owner === "System.Runtime.InteropServices.CollectionsMarshal" ||
        owner === "System.Runtime.InteropServices.ImmutableCollectionsMarshal"
    );
}

// The CLR signature includes hidden out parameters and omitted defaults.
export function noCondition(source: Assembly, owner: string, parent: uint32, result: Type, inputs: Type[]): boolean {
    if (source.raw) {
        return false;
    }
    if (source.attrs.has(parent, "System.Diagnostics.CodeAnalysis.RequiresUnsafeAttribute")) {
        return false;
    }
    if (source.project) {
        if ((parent & 31) === 0 && (source.doc.get(6, parent >> 5, 2) & 8192) !== 0) {
            return false;
        }
        if (
            source.attrs.has(parent, "System.Runtime.InteropServices.LibraryImportAttribute") ||
            source.attrs.has(parent, "System.Runtime.InteropServices.DllImportAttribute")
        ) {
            return false;
        }
    }
    if (source.memorySafetyV2) {
        return true;
    }
    if ((!source.framework && !source.project) || uncheckedOwner(owner) || !ordinary(result)) {
        return false;
    }
    for (const type of inputs) {
        if (!ordinary(type)) {
            return false;
        }
    }
    return true;
}

export function operation(item: mut<Item>, source: Assembly, result: Type, inputs: Type[]): void {
    const link: borrow<Link> = item.link;
    if (
        !source.raw &&
        link.access === "field" &&
        !link.instance &&
        link.field !== 0 &&
        inputs.len() === 0 &&
        (source.doc.get(4, link.field, 0) & 80) === 80 &&
        result.name === link.owner &&
        base(source.doc, source.members.names.get(link.owner) ?? 0) === "System.Enum"
    ) {
        item.whole("thread", "any");
        item.whole("fixed", "yes");
        item.whole("fails", "no");
        item.whole("reenters", "no");
        item.whole("requires", "nothing");
        return;
    }
    // A source signature identifies a callable. Its execution policy
    // is supplied by the bound operation, never inferred from a name.
    if (!source.project) {
        item.whole("thread", "any");
        item.whole("fails", "yes");
        item.whole("reenters", "yes");
    }
    const parent = item.link.field === 0 ? item.link.method * 32 : item.link.field * 32 + 1;
    if (source.raw) {
        item.link.raw = true;
    }
    if (source.raw || source.attrs.has(parent, "System.Diagnostics.CodeAnalysis.RequiresUnsafeAttribute")) {
        item.condition = new Required();
    } else if (noCondition(source, item.link.owner, parent, result, inputs)) {
        item.whole("requires", "nothing");
    } else {
        item.condition = new Unknown();
    }
}
