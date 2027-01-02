import { Aggregate, type Operand } from "../tree/expression.js";
import { type Struct, identifierKey } from "../tree/item.js";
import { Imports, nameParts } from "../tree/names.js";
import type { SourceFiles } from "../tree/tree.js";

export function supportDirectives(modules: SourceFiles): string {
    let support = new Imports();
    let hosts = new Set<string>();
    for (const host of modules.owners) {
        hosts.insert(identifierKey(host.value));
    }
    for (const family of modules.families) {
        support.usingNames.insert(family.value);
    }
    for (const product of modules.products) {
        support.usingNames.insert(product.value);
        const declared = modules.declared.get(product.key);
        if (declared !== null) {
            support.declared.set(product.key, declared);
        }
        if (declared !== null || (product.value !== "Tsonic.Generated" && hosts.contains(identifierKey(product.key)))) {
            support.products.set(product.key, product.value);
            support.aliases.set(product.key, product.key);
        }
    }
    return support.directives();
}

export function importFields(files: mut<Map<uint32, Imports>>, modules: SourceFiles, item: Struct): void {
    const home = modules.homes.get(item.id);
    if (home !== null) {
        if (modules.declared.containsKey(item.type.keyword)) {
            files[home].products.set(item.type.keyword, modules.spaces[home]);
        }
        for (const field of item.fields) {
            importType(files[home], modules, field.keyword);
        }
    }
}

export function importInitializer(file: mut<Imports>, modules: SourceFiles, value: Operand): void {
    if (is<Aggregate>(value)) {
        importType(file, modules, value.type.keyword);
        for (const item of value.items) {
            importInitializer(file, modules, item);
        }
    }
}

// The type at the start of a spelling: Cell in Cell<int>[], Transfer in Transfer.Take(ref x).
export function runtimeHead(part: string): string {
    let name = "";
    for (const character of part) {
        const code = character.code;
        const digit = code >= 48 && code <= 57;
        if (!digit && code !== 95 && !(code >= 65 && code <= 90) && !(code >= 97 && code <= 122)) {
            break;
        }
        name += fromCode(code) ?? "";
    }
    return name;
}

export function importType(file: mut<Imports>, modules: SourceFiles, type: string): void {
    const prefix = "global::Tsonic.Runtime.";
    if (type.contains(prefix)) {
        const parts = type.split(prefix);
        for (let i: uint32 = 1; i < parts.len(); i += 1) {
            file.referencedSupport.insert(runtimeHead(parts[i]));
        }
    }
    const exact = modules.products.get(type);
    if (exact !== null) {
        if (!type.contains("<")) {
            file.products.set(type, exact);
        }
        file.usingNames.insert(exact);
    }
    if (!type.contains("<") && !type.contains("[") && !type.contains("?")) {
        return;
    }
    const parts = nameParts(type);
    for (let i: uint32 = 0; i < parts.len(); i += 2) {
        const name = parts[i];
        const family = i + 1 < parts.len() && parts[i + 1] === "<" ? modules.families.get(name) : null;
        const space = modules.products.get(name);
        if (family !== null) {
            file.usingNames.insert(family);
        } else if (space !== null) {
            file.products.set(name, space);
            file.usingNames.insert(space);
        }
    }
}

// The names of the functions that a file can write without their class: its own, then those of the classes it uses.
export function bindMembers(
    files: mut<Map<uint32, Imports>>,
    modules: SourceFiles,
    classes: Map<string, string[]>,
): void {
    for (const name of modules.owners) {
        const id = name.key;
        const local = modules.spaces[id] + "." + name.value;
        for (const member of classes[local]) {
            files[id].bind(member, local);
        }
        let imports: string[] = [];
        for (const other of files[id].usingClasses) {
            imports.push(other);
        }
        for (const other of imports) {
            for (const member of classes[other]) {
                files[id].bind(member, other);
            }
        }
    }
}
