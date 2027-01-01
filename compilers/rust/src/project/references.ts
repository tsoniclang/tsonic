import { Id } from "@base/identity/id";
import { TextIndex } from "@base/text/text-index";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import type { InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { Origin } from "@core/storage/origin";
import type { TypeId } from "@types/rows/type-rows";
import { kindInterface, kindRecord } from "@types/domains/domains";
import type { Selected } from "../selection/exports.js";
import type { OutputModules } from "../selection/modules.js";
import type { Layout } from "../layout/layout.js";
import type { ImportNames } from "../printer/modules/imports.js";
import { constantWord, externalName, publicIdentifier, typeWord, valueWord } from "../selection/names.js";
import { preludeName, routinePath } from "../selection/members.js";
import { tagged } from "../layout/union.js";
import { concat } from "../platform/format.js";

export class References implements ImportNames {
    private readonly program: borrow<Program, program>;
    private readonly styleNames: boolean;
    private files: TextIndex;
    private ids: List<ModuleId>;
    private paths: TextIndex;
    private constants: TextIndex;
    private declarations: List<Origin | TypeId>;

    constructor(program: Program, modules: OutputModules, selected: Selected, layout: Layout) {
        this.program = program;
        this.styleNames = modules.styleNames;
        this.files = new TextIndex(0xffff_fff0);
        this.paths = new TextIndex(0xffff_fff0);
        this.ids = createList<ModuleId>();
        this.constants = new TextIndex(0xffff_fff0);
        this.declarations = createList<Origin | TypeId>();
        for (let i: uint32 = 0; i < rowCount(modules.files); i += 1) {
            const file = rowAt(modules.files, i);
            this.files.intern(concat("crate::", concat(file.name, "::")));
            appendRow(this.ids, file.id);
        }
        for (let i: uint32 = 0; i < rowCount(selected.selection.facts.demand); i += 1) {
            const row = rowAt(selected.selection.facts.demand, i);
            const id = row.subject;
            if (row.reason === "Constant" && is<Id<ModuleConstantKey>>(id)) {
                const path = layout.constants.path(id.position);
                this.add(path, program.constant(id).origin);
                this.constants.intern(path);
            }
            if (row.reason === "Code" && is<Id<InstanceKey>>(id)) {
                const item = layout.routines.at(id);
                if (item.owner === null) {
                    this.add(routinePath(item), program.instance(id).origin);
                }
            }
        }
        for (let i: uint32 = 0; i < selected.structs.types.count(); i += 1) {
            const type = selected.structs.types.at(i);
            const kind = program.types.kind(type);
            if (tagged(program, type)) {
                this.add(layout.structs.unions.path(program, type, false), type);
            } else if (program.classLayout(type) !== null || kind.same(kindRecord) || kind.same(kindInterface)) {
                this.add(layout.structs.path(type), type);
            }
        }
        for (let i: uint32 = 0; i < selected.providers.externals.count(); i += 1) {
            const id = selected.providers.externals.at(i);
            this.add(concat("crate::", externalName(id)), program.external(id).origin);
        }
    }

    private add(this: mut<References>, path: string, declaration: Origin | TypeId): void {
        const key = this.paths.intern(path);
        if (key === null) {
            throw new Error("Rust declaration path limit");
        }
        if (key === rowCount(this.declarations)) {
            appendRow(this.declarations, declaration);
        }
    }

    scope(prefix: string): boolean {
        return (
            prefix === "crate::tsonic_types::" ||
            prefix === "crate::tsonic_threads::" ||
            this.files.lookup(prefix) !== null
        );
    }

    preferred(prefix: string, path: string): string | null {
        const file = this.files.lookup(prefix);
        const key = this.paths.lookup(path);
        if (file === null || key === null) {
            return null;
        }
        const declaration = rowAt(this.declarations, key);
        const name = this.program.importName(rowAt(this.ids, file), declaration);
        if (name === null || !name.renamed) {
            return null;
        }
        const styled =
            this.constants.lookup(path) !== null
                ? constantWord(name.text, this.styleNames)
                : is<Origin>(declaration)
                  ? valueWord(name.text, this.styleNames)
                  : typeWord(name.text, this.styleNames);
        return preludeName(styled) ? null : publicIdentifier(styled);
    }

    distinguish(path: string, parent: string, name: string): string {
        const key = this.paths.lookup(path);
        const isType = key !== null && !is<Origin>(rowAt(this.declarations, key));
        const pair = concat(parent, concat("_", name));
        return publicIdentifier(isType ? typeWord(pair, true) : valueWord(pair, true));
    }
}
