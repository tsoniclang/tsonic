import { identity } from "../../layout/class.js";
import type { Program } from "@program/rows/program";
import { TypeNames } from "@program/types/public-names";
import { siteOf } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import { className, identifier } from "../../layout/platform.js";
import type { Transport } from "../../tree/binding.js";
import { PublicAlias, PublicRoot, PublicType, type Publication } from "../../tree/publication.js";

export function encoded(name: string): string {
    let parts: string[] = [];
    for (const character of name) {
        parts.push(`_${character.code}`);
    }
    return parts.join("");
}

export function memberName(name: string): string {
    if (!identifier(name) || name.startsWith("Encoded_")) {
        return "Encoded" + encoded(name);
    }
    return name;
}

function spelling(name: string): string {
    return className(memberName(name));
}

function moduleName(stem: string): string {
    for (const character of stem) {
        const first = character.code;
        if (first >= 97 && first <= 122) {
            const tail = stem.slice(stem.next(stem.start()) ?? stem.end(), stem.end());
            return spelling((fromCode(first - 32) ?? "") + tail);
        }
        break;
    }
    return spelling(stem);
}

export class Names {
    readonly shared: borrow<TypeNames, names>;
    private duplicates: Set<string>;
    private sharedPaths: Set<string>;
    private readonly space: string;
    constructor(names: TypeNames, space: string) {
        this.space = space;
        this.shared = names;
        this.duplicates = new Set<string>();
        this.sharedPaths = new Set<string>();
    }

    qualify(this: mut<Names>, rows: Publication[]): boolean {
        let seen = new Map<string, string>();
        let packages = new Map<string, string>();
        seen.set("Host", "runtime");
        for (const row of rows) {
            const source = packages.get(row.root.module);
            if (source !== null && source !== row.root.instance) {
                this.sharedPaths.insert(row.root.module);
                this.duplicates.insert(row.owner);
            }
            packages.set(row.root.module, row.root.instance);
            const key = "module:" + row.root.module;
            const first = seen.get(row.owner);
            if (first !== null && first !== key) {
                this.duplicates.insert(row.owner);
            }
            seen.set(row.owner, key);
            if (row.method === row.owner) {
                this.duplicates.insert(row.owner);
            }
            for (const type of row.types) {
                if (type.name === "Dispose" && (type.category === "reference" || type.category === "owner")) {
                    this.duplicates.insert(type.name);
                }
                const prior = seen.get(type.name);
                if (prior !== null && prior !== type.code) {
                    this.duplicates.insert(type.name);
                }
                seen.set(type.name, type.code);
            }
        }
        return this.duplicates.len() !== 0;
    }

    owner(root: PublicRoot): string {
        const module = root.module;
        const path = module.split("/");
        const leaf = path[path.len() - 1];
        const name = moduleName(leaf.slice(leaf.start(), leaf.findLast(".ts") ?? leaf.end()));
        if (!this.duplicates.contains(name)) {
            return name;
        }
        return "Module" + encoded(module) + (this.sharedPaths.contains(module) ? "__" + encoded(root.instance) : "");
    }

    // Escapes belong to C# syntax. The assembly and manifest see the
    // identifier itself, including when a keyword names a field or type.
    expose(slot: mut<Transport>, name: string): void {
        slot.spelling = className(name);
        slot.native = "global::" + this.space + "." + slot.spelling;
    }

    describe(program: Program, id: TypeId, handle: boolean): PublicType {
        const layout = program.classLayout(id);
        const alias = this.shared.alias(id);
        const code = this.shared.code(id);
        const kind = handle ? (identity(program, id) ? "reference" : "owner") : layout === null ? "record" : "class";
        const raw = layout !== null ? layout.name : alias !== null ? alias.name : "Record_" + code;
        const origin = layout !== null ? layout.origin : alias !== null ? alias.origin : null;
        const at = origin === null ? null : siteOf(program, origin);
        let name = memberName(raw);
        if (this.duplicates.contains(name)) {
            name += (at === null ? "" : encoded(at.source)) + "_" + code;
        }
        let type = new PublicType(name, this.space + "." + name, kind, code, this.shared.collided(id));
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
