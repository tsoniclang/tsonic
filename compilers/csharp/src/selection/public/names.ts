import { identity } from "../../layout/class.js";
import type { Program } from "@program/rows/program";
import { TypeNames } from "@program/types/public-names";
import { siteOf } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import { identifierKey } from "../../tree/item.js";
import { className, title } from "../../layout/platform.js";
import type { Transport } from "../../tree/binding.js";
import { PublicAlias, PublicRoot, PublicType, type Publication } from "../../tree/publication.js";

export function packageSpace(name: string, style: boolean): string {
    if (name.isEmpty()) {
        return "Unnamed";
    }
    let names: string[] = [];
    for (const part of identifierKey(name).split("/")) {
        names.push(className(part.isEmpty() ? "_" : title(part, style)));
    }
    return names.join(".");
}

export function memberName(name: string, style: boolean): string {
    return identifierKey(className(title(name, style)));
}

function directory(module: string, style: boolean): string {
    const parts = module.split("/");
    let names: string[] = [];
    for (let i: uint32 = 0; i + 1 < parts.len(); i += 1) {
        names.push(className(title(parts[i], style)));
    }
    return names.len() === 0 ? "" : names.join(".") + ".";
}

function fileName(module: string, style: boolean): string {
    const path = module.split("/");
    const leaf = path[path.len() - 1];
    return className(title(leaf.slice(leaf.start(), leaf.findLast(".ts") ?? leaf.end()), style));
}

export class Names {
    readonly shared: borrow<TypeNames, names>;
    private duplicates: Set<string>;
    private sharedPaths: Set<string>;
    private readonly space: string;
    readonly style: boolean;
    constructor(names: TypeNames, space: string, style: boolean) {
        this.space = space;
        this.style = style;
        this.shared = names;
        this.duplicates = new Set<string>();
        this.sharedPaths = new Set<string>();
    }

    qualify(this: mut<Names>, rows: Publication[]): boolean {
        let files = new Map<string, string>();
        let types = new Map<string, string>();
        let directories = new Set<string>();
        for (const row of rows) {
            const source = row.root.instance + "/" + row.root.module;
            const previous = files.get(row.owner);
            if (previous !== null && previous !== source) {
                this.sharedPaths.insert(row.owner);
            }
            files.set(row.owner, source);
            let path = "";
            const pieces = row.owner.split(".");
            for (let i: uint32 = 0; i + 1 < pieces.len(); i += 1) {
                path += pieces[i];
                directories.insert(path);
                path += ".";
            }
            for (const type of row.types) {
                if (type.name === "Dispose" && (type.category === "reference" || type.category === "owner")) {
                    this.duplicates.insert(type.qualified);
                }
                const prior = types.get(type.qualified);
                if (prior !== null && prior !== type.code) {
                    this.duplicates.insert(type.qualified);
                }
                types.set(type.qualified, type.code);
            }
        }
        for (const file of files) {
            if (
                file.key === "Host" ||
                directories.contains(file.key) ||
                types.containsKey((this.space + "." + file.key).split("@").join(""))
            ) {
                this.duplicates.insert(file.key);
            }
        }
        return this.duplicates.len() !== 0 || this.sharedPaths.len() !== 0;
    }

    owner(root: PublicRoot): string {
        const stem = directory(root.module, this.style) + fileName(root.module, this.style);
        if (this.sharedPaths.contains(stem)) {
            return packageSpace(root.instance, this.style) + "." + stem;
        }
        return this.duplicates.contains(stem) ? stem + "Module" : stem;
    }

    expose(slot: mut<Transport>, description: PublicType): void {
        slot.spelling = className(description.name);
        let path: string[] = [];
        for (const piece of description.qualified.split(".")) {
            path.push(className(piece));
        }
        slot.native = "global::" + path.join(".");
    }

    describe(program: Program, id: TypeId, handle: boolean): PublicType {
        const layout = program.classLayout(id);
        const alias = this.shared.alias(id);
        const code = this.shared.code(id);
        const kind = handle ? (identity(program, id) ? "reference" : "owner") : layout === null ? "record" : "class";
        const raw = alias !== null ? alias.name : layout !== null ? layout.name : "Record_" + code;
        const origin = alias !== null ? alias.origin : layout !== null ? layout.origin : null;
        const at = origin === null ? null : siteOf(program, origin);
        const folder = at === null ? "" : directory(at.source, this.style);
        const space = (this.space + "." + folder).split("@").join("");
        let name = memberName(raw, this.style);
        if (this.duplicates.contains(space + name)) {
            const closed = memberName(this.shared.type(id), this.style);
            name =
                closed !== name && !closed.isEmpty()
                    ? closed
                    : (at === null ? "Data" : identifierKey(fileName(at.source, this.style))) + name;
        }
        let type = new PublicType(name, space + name, kind, code, this.shared.collided(id));
        if (at !== null) {
            type.source = at.source;
            type.instance = at.instance;
            type.start = at.start;
        }
        for (let i: uint32 = 0; i < program.aliases(); i += 1) {
            const row = program.alias(i);
            if (!row.type.same(id) || !this.shared.selected(row.root)) {
                continue;
            }
            if (alias !== null && row.root.same(alias.root) && row.name === raw) {
                continue;
            }
            const home = program.module(row.root);
            type.aliases.push(new PublicAlias(new PublicRoot(home.packageInstance, home.name), row.name));
        }
        return move(type);
    }
}
