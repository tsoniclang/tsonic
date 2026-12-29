// What the headers of a file for all targets use. Its bodies are not there, so an import can be left without a use.
import { TextIndex } from "../../base/text/text-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { patternNames } from "../../syntax/grammar/pattern-names.js";
import { Parts } from "../../syntax/nodes/parts.js";
import { Contract, Field, Link, ModuleConstant, ModuleList, Routine } from "../../syntax/nodes/declaration.js";
import {
    contractInterface,
    moduleExportList,
    moduleImport,
    moduleTypeImport,
    moduleTypeExport,
    typeOnlyLink,
} from "../../syntax/tokens/declaration-roles.js";
import {
    linkNameRole,
    memberNameRole,
    bindingNameRole,
    receiverNameRole,
    valueNameRole,
} from "../../syntax/tokens/leaves.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { localName } from "./destructuring.js";
import { pointed } from "./declaration.js";

export function nameAt(file: ParsedFile, node: uint32): string {
    const data = file.rows.production(node);
    if (!is<Identifier>(data)) {
        throw new Error("Expected a name");
    }
    return file.rows.words.key(data.name.position);
}

// Before file placement, only a unique module value with no intervening local can be
// used as a known declaration. Counts include imports for which there is no answer yet.
export class ModuleValues {
    private counts: Uint32Vector;

    constructor(file: ParsedFile) {
        this.counts = zeros(file.rows.words.count());
        for (let i: uint32 = 0; i < file.rows.childCount(0); i += 1) {
            const node = file.rows.child(0, i);
            const data = file.rows.production(node);
            if (is<Routine>(data)) {
                recordBinding(file, node + data.name.offset, this.counts, null);
            }
            if (is<ModuleConstant>(data)) {
                recordBinding(file, node + data.name.offset, this.counts, null);
            }
            if (is<Contract>(data) && !data.role.same(contractInterface)) {
                recordBinding(file, node + data.header.name.offset, this.counts, null);
            }
            if (!is<ModuleList>(data) || !data.role.same(moduleImport)) {
                continue;
            }
            for (let j: uint32 = 0; j < data.links.count; j += 1) {
                const at = file.rows.child(node, data.links.first + j);
                const link = file.rows.production(at);
                if (!is<Link>(link) || link.role.same(typeOnlyLink)) {
                    continue;
                }
                recordBinding(
                    file,
                    at + (link.alias === null ? link.name.offset : link.alias.offset),
                    this.counts,
                    null,
                );
            }
        }
    }

    unbound(word: uint32): boolean {
        return this.counts.at(word) === 0;
    }

    unique(file: ParsedFile, node: uint32): boolean {
        const data = file.rows.production(node);
        return is<Identifier>(data) && this.counts.at(data.name.position) === 1;
    }

    // Preorder visits a region before any of its uses. A nested declaration can never
    // outlast an outer one, so keeping the furthest end per word suffices.
    uses(file: ParsedFile, known: TextIndex): Uint32Vector {
        let result = zeros(file.count());
        let until = zeros(file.rows.words.count());
        for (let at: uint32 = 0; at < file.count(); at += 1) {
            const row = file.rows.production(at);
            if (is<Identifier>(row) && row.role.same(valueNameRole)) {
                const word = row.name.position;
                if (
                    until.at(word) <= at &&
                    this.counts.at(word) === 1 &&
                    known.lookup(file.rows.words.key(word)) !== null
                ) {
                    result.replace(at, 1);
                }
            }
            const end = at + file.rows.width(at);
            for (let slot: uint32 = 0; slot < file.rows.childCount(at); slot += 1) {
                const item = file.rows.child(at, slot);
                const name = localName(file.rows.production(item));
                if (name !== null) {
                    recordBinding(file, item + name.offset, until, end);
                }
            }
        }
        return move(result);
    }
}

// Count module declarations. For local declarations record the end of the region instead.
function recordBinding(file: ParsedFile, node: uint32, words: mut<Uint32Vector>, end: uint32 | null): void {
    const data = file.rows.production(node);
    if (is<Identifier>(data)) {
        const word = data.name.position;
        const previous = words.at(word);
        if (end === null) {
            words.replace(word, previous + 1);
        } else if (previous < end) {
            words.replace(word, end);
        }
    } else if (is<Parts>(data)) {
        const parts = patternNames(file, node);
        for (let i: uint32 = 0; i < parts.count(); i += 1) {
            recordBinding(file, file.rows.child(parts.at(i), 0), words, end);
        }
    }
}

function usedName(file: ParsedFile, data: Identifier): string | null {
    if (
        data.role.same(linkNameRole) ||
        data.role.same(memberNameRole) ||
        data.role.same(bindingNameRole) ||
        data.role.same(receiverNameRole)
    ) {
        return null;
    }
    const text = file.rows.words.key(data.name.position);
    const name = pointed(text);
    return name === null ? text : name.space;
}

// For a class parameter with the same spelling as an import the field uses the parameter.
function omittedFields(file: ParsedFile, imports: TextIndex): Uint32Vector {
    let omitted = zeros(file.count());
    let local = zeros(file.rows.words.count());
    for (let index: uint32 = 0; index < file.rows.childCount(0); index += 1) {
        const node = file.rows.child(0, index);
        const data = file.rows.production(node);
        if (!is<Contract>(data)) {
            continue;
        }
        const parameters = data.header.parameters;
        if (parameters !== null) {
            const list = node + parameters.offset;
            for (let slot: uint32 = 0; slot < file.rows.childCount(list); slot += 1) {
                const parameter = file.rows.child(list, slot);
                recordBinding(file, file.rows.child(parameter, 0), local, node + file.rows.width(node));
            }
        }
        for (let slot: uint32 = 0; slot < data.members.count; slot += 1) {
            const member = file.rows.child(node, data.members.first + slot);
            const field = file.rows.production(member);
            if (!is<Field>(field) || !field.restricted) {
                continue;
            }
            const end = member + file.rows.width(member);
            for (let at = member + field.annotation.offset; at < end; at += 1) {
                const use = file.rows.production(at);
                if (is<Identifier>(use) && local.at(use.name.position) <= at) {
                    const name = usedName(file, use);
                    if (name !== null && imports.lookup(name) !== null) {
                        omitted.replace(member, 1);
                        break;
                    }
                }
            }
        }
    }
    return move(omitted);
}

export class Outline {
    private used: TextIndex;

    constructor(file: ParsedFile) {
        this.used = new TextIndex(0xffff_ffff);
        for (let node: uint32 = 0; node < file.count(); node += 1) {
            const data = file.rows.production(node);
            // A list without a path passes on what the file has, so it uses its names.
            if (is<ModuleList>(data) && data.path === null) {
                this.list(file, node, data);
            }
            if (is<Field>(data) && data.restricted && file.unit().form()) {
                const width = file.rows.width(node);
                node += width - 1;
                continue;
            }
            if (is<Identifier>(data)) {
                const name = usedName(file, data);
                if (name !== null) {
                    this.used.intern(name);
                }
            }
        }
    }

    // Count public uses before following imports of a displaced file. Keep private fields as local
    // representation evidence unless their type needs an import used only by private members.
    displace(file: mut<ParsedFile>): void {
        let imports = new TextIndex(0xffff_ffff);
        for (let index: uint32 = 0; index < file.rows.childCount(0); index += 1) {
            const node = file.rows.child(0, index);
            const data = file.rows.production(node);
            if (!is<ModuleList>(data) || (!data.role.same(moduleImport) && !data.role.same(moduleTypeImport))) {
                continue;
            }
            for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
                const child = file.rows.child(node, data.links.first + slot);
                const link = file.rows.production(child);
                if (is<Link>(link) && !this.follows(file, data, child)) {
                    const alias = link.alias;
                    imports.intern(nameAt(file, child + (alias === null ? link.name.offset : alias.offset)));
                }
            }
        }
        if (imports.count() === 0) {
            return;
        }
        const omitted = omittedFields(file, imports);
        for (let index: uint32 = 0; index < file.rows.childCount(0); index += 1) {
            const node = file.rows.child(0, index);
            if (is<Contract>(file.rows.production(node))) {
                file.rows.omitFields(node, omitted);
            }
        }
    }

    private list(this: mut<Outline>, file: ParsedFile, node: uint32, data: ModuleList): void {
        for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
            const child = file.rows.child(node, data.links.first + slot);
            const link = file.rows.production(child);
            if (!is<Link>(link)) {
                throw new Error("Expected a module link");
            }
            this.used.intern(nameAt(file, child + link.name.offset));
        }
    }

    // Source imports already resolved by discovery remain subject to the ordinary name checks.
    keep(this: mut<Outline>, file: ParsedFile, node: uint32, data: ModuleList, before: Outline | null): void {
        for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
            const child = file.rows.child(node, data.links.first + slot);
            // Only a previously used name can have lost all uses to a discarded arm.
            if (before !== null && before.follows(file, data, child)) {
                continue;
            }
            const link = file.rows.production(child);
            if (!is<Link>(link)) {
                throw new Error("Expected a module link");
            }
            const alias = link.alias;
            this.used.intern(nameAt(file, child + (alias === null ? link.name.offset : alias.offset)));
        }
    }

    // Whether a header uses what this link brings into the file. What is passed on from another module always counts.
    follows(file: ParsedFile, list: ModuleList, node: uint32): boolean {
        if (list.role.same(moduleExportList) || list.role.same(moduleTypeExport)) {
            return true;
        }
        const link = file.rows.production(node);
        if (!is<Link>(link)) {
            throw new Error("Expected a module link");
        }
        const alias = link.alias;
        return this.used.lookup(nameAt(file, node + (alias === null ? link.name.offset : alias.offset))) !== null;
    }

    // One for each path that a header needs, in the order of the paths, and zero for the others.
    paths(file: ParsedFile): Uint32Vector {
        let result = new Uint32Vector(0xffff_ffff);
        for (let index: uint32 = 0; index < file.rows.childCount(0); index += 1) {
            const item = file.rows.child(0, index);
            const data = file.rows.production(item);
            if (!is<ModuleList>(data) || data.path === null) {
                continue;
            }
            let needed: uint32 = data.whole ? 1 : 0;
            for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
                if (this.follows(file, data, file.rows.child(item, data.links.first + slot))) {
                    needed = 1;
                }
            }
            result.append(needed);
        }
        return move(result);
    }
}
