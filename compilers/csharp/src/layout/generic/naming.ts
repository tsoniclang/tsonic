import type { TypeNames } from "@program/types/public-names";
import type { TypeId } from "@types/rows/type-rows";
import { distinct, identifierKey } from "../../tree/item.js";
import { className, title } from "../platform.js";

export function qualifiedProduct(
    naming: TypeNames,
    type: TypeId,
    stems: Set<string>,
    used: Set<string>,
    style: boolean,
): string {
    let name = className(title(naming.type(type), style));
    const home = naming.home(type);
    if (home === null || (!stems.contains(name) && !used.contains(name))) {
        return name;
    }
    const path = naming.path(home).split("/");
    for (let end = path.len(); end !== 0; end -= 1) {
        const part = path[end - 1];
        if (part.isEmpty() || (end === 1 && part === "project")) {
            continue;
        }
        const word = identifierKey(className(title(part, style)));
        if (word === identifierKey(name)) {
            continue;
        }
        name = className(word + identifierKey(name));
        if (!stems.contains(name) && !used.contains(name)) {
            break;
        }
    }
    return name;
}

export function reservedProduct(name: string): boolean {
    return (
        name === "CompilerServices" ||
        name === "Start" ||
        name === "ExportCalls" ||
        name === "ProcessCells" ||
        name === "RawLayouts" ||
        name === "RawStorage" ||
        name === "RawAddress" ||
        name === "PointerWord" ||
        name === "NativeSymbols" ||
        name === "Absent" ||
        name === "Payload" ||
        name === "Storage" ||
        name === "Fields"
    );
}

export function productName(name: string, taken: mut<Set<string>>): string {
    if (reservedProduct(name)) {
        taken.insert(name);
    }
    return distinct(className(name), taken);
}
