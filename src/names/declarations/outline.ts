// What the headers of a file for all targets use. Its bodies are not there, so an import can be left without a use.
import { TextIndex } from "../../base/text/text-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { Link, ModuleList } from "../../syntax/nodes/declaration.js";
import { moduleExportList, moduleTypeExport } from "../../syntax/tokens/declaration-roles.js";
import { linkNameRole, memberNameRole, bindingNameRole, receiverNameRole } from "../../syntax/tokens/leaves.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { pointed } from "./declaration.js";

export function nameAt(file: ParsedFile, node: uint32): string {
    const data = file.rows.production(node);
    if (!is<Identifier>(data)) throw new Error("Expected a name");
    return file.rows.words.key(data.name.position);
}

export class Outline {
    private used: TextIndex;

    constructor(file: ParsedFile) {
        this.used = new TextIndex(0xffff_ffff);
        for (let node: uint32 = 0; node < file.count(); node += 1) {
            const data = file.rows.production(node);
            // A list without a path passes on what the file has, so it uses its names.
            if (is<ModuleList>(data) && data.path === null) this.list(file, node, data);
            if (!is<Identifier>(data) || data.role.same(linkNameRole) || data.role.same(memberNameRole)
                || data.role.same(bindingNameRole) || data.role.same(receiverNameRole)) continue;
            const text = file.rows.words.key(data.name.position);
            const name = pointed(text);
            this.used.intern(name === null ? text : name.space);
        }
    }

    private list(this: mut<Outline>, file: ParsedFile, node: uint32, data: ModuleList): void {
        for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
            const child = file.rows.child(node, data.links.first + slot);
            const link = file.rows.production(child);
            if (!is<Link>(link)) throw new Error("Expected a module link");
            this.used.intern(nameAt(file, child + link.name.offset));
        }
    }

    // Source imports already resolved by discovery remain subject to the ordinary name checks.
    keep(this: mut<Outline>, file: ParsedFile, node: uint32, data: ModuleList): void {
        for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
            const child = file.rows.child(node, data.links.first + slot);
            const link = file.rows.production(child);
            if (!is<Link>(link)) throw new Error("Expected a module link");
            const alias = link.alias;
            this.used.intern(nameAt(file, child + (alias === null ? link.name.offset : alias.offset)));
        }
    }

    // Whether a header uses what this link brings into the file. What is passed on from another module always counts.
    follows(file: ParsedFile, list: ModuleList, node: uint32): boolean {
        if (list.role.same(moduleExportList) || list.role.same(moduleTypeExport)) return true;
        const link = file.rows.production(node);
        if (!is<Link>(link)) throw new Error("Expected a module link");
        const alias = link.alias;
        return this.used.lookup(nameAt(file, node + (alias === null ? link.name.offset : alias.offset))) !== null;
    }

    // One for each path that a header needs, in the order of the paths, and zero for the others.
    paths(file: ParsedFile): Uint32Vector {
        let result = new Uint32Vector(0xffff_ffff);
        for (let index: uint32 = 0; index < file.rows.childCount(0); index += 1) {
            const item = file.rows.child(0, index);
            const data = file.rows.production(item);
            if (!is<ModuleList>(data) || data.path === null) continue;
            let needed: uint32 = data.whole ? 1 : 0;
            for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
                if (this.follows(file, data, file.rows.child(item, data.links.first + slot))) needed = 1;
            }
            result.append(needed);
        }
        return move(result);
    }
}
