// Part 13 §7. Decide which platform signatures can ask for native types before descriptions.
import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { Uint32Vector } from "../base/identity/uint32-vector.js";
import { TextIndex } from "../base/text/text-index.js";
import { ModuleValues, nameAt } from "../names/declarations/outline.js";
import type { Discovery } from "../names/modules/discovery.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import { rowAt, rowCount } from "../platform/list.js";
import { findUnits, sliceUnits } from "../platform/strings.js";
import { ForeignFact } from "../source/facts.js";
import type { ModuleKey } from "../source/project.js";
import type { ParsedFile } from "../syntax/events/file.js";
import { externalOperation, Link, ModuleList, Routine } from "../syntax/nodes/declaration.js";
import { Member } from "../syntax/nodes/expression.js";
import { Identifier } from "../syntax/nodes/production.js";
import { moduleImport, moduleTypeImport, namespaceLink, typeOnlyLink } from "../syntax/tokens/declaration-roles.js";
import type { Admitted } from "./input.js";
import type { ProjectInput } from "./input-data.js";

// A namespace member has the same binding as a named import of that member.
export function fieldOf(file: ParsedFile, at: uint32): uint32 {
    if (at === 0) return 0;
    const parent = file.rows.production(at - 1);
    if (!is<Member>(parent) || parent.receiver.offset !== 1) return 0;
    const field = file.rows.production(at - 1 + parent.name.offset);
    return is<Identifier>(field) ? field.name.position + 1 : 0;
}

class Local {
    named: PairIndex;
    spaces: PairIndex;

    constructor() {
        this.named = new PairIndex();
        this.spaces = new PairIndex();
    }

    bind(this: mut<Local>, file: ParsedFile, at: uint32, family: uint32): void {
        const name = file.rows.production(at);
        if (is<Identifier>(name)) this.named.insert(name.name.position, 0, family);
    }
}

// Key by the actual source module and declared spelling. The rules select
// declarations, never destination spellings or a convention about filenames.
export class Platform {
    private words: TextIndex;
    private families: PairIndex;
    private activity: Uint32Vector;
    private publicModules: PairIndex;

    constructor(input: ProjectInput, admitted: Admitted) {
        this.words = new TextIndex(0xffff_ffff);
        this.families = new PairIndex();
        this.activity = new Uint32Vector(0xffff_ffff);
        this.publicModules = new PairIndex();
        let ids = new TextIndex(0xffff_ffff);
        for (let i: uint32 = 0; i < rowCount(input.statements); i += 1) {
            const item = rowAt(input.statements, i);
            const row = item.row;
            if (row !== null && is<ForeignFact>(row.fact) && row.fact.name === "foreignModule") ids.intern(item.id);
        }
        if (ids.count() === 0) return;
        for (let i: uint32 = 0; i < rowCount(input.descriptions); i += 1) {
            const source = rowAt(input.descriptions, i);
            if (source.native !== null) continue;
            const module = admitted.catalog.find(source.key);
            if (module === null) continue;
            for (let j: uint32 = 0; j < rowCount(source.items); j += 1) {
                const item = rowAt(source.items, j);
                if (ids.lookup(item.id) === null) continue;
                const end = findUnits(item.name, "(", 0);
                const name = end === null ? item.name : sliceUnits(item.name, 0, end);
                if (name === null) continue;
                const word = this.words.intern(name);
                if (word !== null && this.families.insert(module.position, word, this.activity.count()) === null) this.activity.append(0);
            }
        }
        if (!input.application) {
            for (let i: uint32 = 0; i < admitted.roots.count(); i += 1) this.publicModules.insert(admitted.roots.at(i).position, 0, 0);
        }
        for (let i: uint32 = 0; i < admitted.providers.count(); i += 1) this.publicModules.insert(admitted.providers.at(i).position, 0, 0);
    }

    needed(): boolean { return this.families.count() !== 0; }

    private family(module: uint32, name: string): uint32 | null {
        const word = this.words.lookup(name);
        return word === null ? null : this.families.lookup(module, word);
    }

    private links(this: mut<Platform>, file: ParsedFile, node: uint32, module: uint32, local: mut<Local>): void {
        const list = file.rows.production(node);
        if (!is<ModuleList>(list) || list.role.same(moduleTypeImport)) return;
        if (list.whole) this.publicModules.insert(module, 0, 0);
        for (let i: uint32 = 0; i < list.links.count; i += 1) {
            const at = file.rows.child(node, list.links.first + i);
            const link = file.rows.production(at);
            if (!is<Link>(link) || link.role.same(typeOnlyLink)) continue;
            const original = at + link.name.offset;
            const alias = link.alias === null ? original : at + link.alias.offset;
            if (link.role.same(namespaceLink)) {
                const space = file.rows.production(alias);
                if (is<Identifier>(space)) local.spaces.insert(space.name.position, 0, module);
                continue;
            }
            const family = this.family(module, nameAt(file, original));
            if (family === null) continue;
            if (list.role.same(moduleImport)) local.bind(file, alias, family);
            else this.retain(family);
        }
    }

    private retain(this: mut<Platform>, family: uint32): void {
        this.activity.replace(family, 2);
    }

    private reference(this: mut<Platform>, file: ParsedFile, local: Local, word: uint32, field: uint32, live: boolean): void {
        const space = local.spaces.lookup(word, 0);
        const family = space !== null && field !== 0 ? this.family(space, file.rows.words.key(field - 1)) : local.named.lookup(word, 0);
        if (family === null) return;
        if (live) this.retain(family);
        else if (this.activity.at(family) === 0) this.activity.replace(family, 1);
    }

    private uses(this: mut<Platform>, file: ParsedFile, local: Local): void {
        if (local.named.count() === 0 && local.spaces.count() === 0) return;
        const active = new ModuleValues(file).uses(file, null);
        for (let i: uint32 = 1; i < file.count(); i += 1) {
            const row = file.rows.production(i);
            if (is<Identifier>(row) && active.at(i) !== 0) this.reference(file, local, row.name.position, fieldOf(file, i), true);
            if (!is<ModuleList>(row) || row.path !== null) continue;
            for (let j: uint32 = 0; j < row.links.count; j += 1) {
                const child = file.rows.child(i, row.links.first + j);
                const link = file.rows.production(child);
                if (!is<Link>(link)) continue;
                const name = file.rows.production(child + link.name.offset);
                if (is<Identifier>(name)) this.reference(file, local, name.name.position, 0, true);
            }
        }
        for (let i: uint32 = 0; i < file.removedNames.count(); i += 2) {
            this.reference(file, local, file.removedNames.at(i), file.removedNames.at(i + 1), false);
        }
    }

    private read(this: mut<Platform>, discovery: Discovery, admitted: Admitted, position: uint32): void {
        const file = discovery.file(position);
        const module = file.unit().id().position;
        let local = new Local();
        let path: uint32 = 0;
        for (let i: uint32 = 0; i < file.rows.childCount(0); i += 1) {
            const node = file.rows.child(0, i);
            const row = file.rows.production(node);
            if (is<Routine>(row)) {
                const name = node + row.name.offset;
                if (!is<Identifier>(file.rows.production(name))) continue;
                const family = this.family(module, nameAt(file, name));
                if (family === null) continue;
                local.bind(file, name, family);
                if (!externalOperation(row)) this.retain(family);
            }
            if (!is<ModuleList>(row) || row.path === null) continue;
            const address = discovery.request(position, path);
            path += 1;
            if (address === null) continue;
            const owner = is<Id<ModuleKey>>(address) ? address : admitted.paths.destination(address);
            if (owner !== null) this.links(file, node, owner.position, local);
        }
        this.uses(file, local);
    }

    private exclude(file: mut<ParsedFile>): void {
        const module = file.unit().id().position;
        for (let i: uint32 = 0; i < file.rows.childCount(0); i += 1) {
            const node = file.rows.child(0, i);
            const row = file.rows.production(node);
            if (!is<Routine>(row) || !externalOperation(row) || !is<Identifier>(file.rows.production(node + row.name.offset))) continue;
            if (row.modifiers.exported && this.publicModules.lookup(module, 0) !== null) continue;
            const family = this.family(module, nameAt(file, node + row.name.offset));
            if (family !== null && this.activity.at(family) === 1) file.inactive.insert(node, 0, 0);
        }
    }

    select(this: mut<Platform>, discovery: mut<Discovery>, admitted: Admitted): void {
        if (!this.needed()) return;
        for (let i: uint32 = 0; i < discovery.fileCount(); i += 1) this.read(discovery, admitted, i);
        for (let i: uint32 = 0; i < discovery.fileCount(); i += 1) this.exclude(discovery.selectFile(i));
    }
}
