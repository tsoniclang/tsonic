import type { ModuleKey } from "@source/project";
import { ById, ByName, type Choice } from "@program/targets/publication/select";
import { appendRow } from "@platform/list";
import type { ExternalKey } from "@core/storage/key";
import type { ClassLayout } from "@core/storage/layout";
import type { TypeRow } from "@types/rows/type-rows";
import { sourceMember, supply } from "./selection/names.js";
import { qualified, identifier } from "./layout/platform.js";
import { Id } from "@base/identity/id";
import { invalidRange, isUint32 } from "@platform/core";
import type { Entry, External } from "@program/rows/boundary";
import type { Assembly, Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { selectProgram } from "./selection/modules.js";
import { emitProject, CSharpEmission } from "./project/emission.js";
import { CSharpOptions } from "./selection/options.js";

export function createOptions(): CSharpOptions {
    return new CSharpOptions();
}

export function selectEntry(options: mut<CSharpOptions>, entry: uint32): void {
    if (!isUint32(entry)) {
        invalidRange("Invalid position");
    }
    appendRow<Choice>(options.entries, new ById(new Id<Entry>(entry)));
}

export function selectNamed(options: mut<CSharpOptions>, root: uint32, name: string): void {
    if (!isUint32(root)) {
        invalidRange("Invalid module");
    }
    appendRow<Choice>(options.entries, new ByName(new Id<ModuleKey>(root), name));
}

export function emitCSharp(assembly: mut<Assembly>, options: owned<CSharpOptions>): CSharpEmission {
    const selected = selectProgram(assembly, options);
    if (is<Refusal>(selected)) {
        return new CSharpEmission(null, selected);
    }
    return emitProject(assembly.program, options, selected);
}

export class ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly name: string;
    readonly constructs: boolean;
    readonly declaringClass: string | null;

    constructor(program: Program, external: External) {
        const module = program.module(external.module);
        this.id = external.rules.id;
        this.instance = module.packageInstance;
        this.source = module.name;
        this.name = external.name;
        this.constructs = external.constructs();
        const owner = external.declaringClass;
        this.declaringClass = owner === null ? null : program.name(owner);
    }
}

export function externals(program: Program): ExternalSite[] {
    let result: ExternalSite[] = [];
    let seen = new Set<string>();
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const row = program.external(new Id<ExternalKey>(i));
        if (seen.insert(row.rules.id)) {
            result.push(new ExternalSite(program, row));
        }
    }
    return move(result);
}

export class ExternalType {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly name: string;

    constructor(program: Program, id: string, layout: ClassLayout) {
        const module = program.module(program.site(layout.origin).module);
        this.id = id;
        this.instance = module.packageInstance;
        this.source = module.name;
        this.name = layout.name;
    }
}

export function externalTypes(program: Program): ExternalType[] {
    let result: ExternalType[] = [];
    let seen = new Set<string>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const layout: borrow<ClassLayout | null> = program.classLayout(new Id<TypeRow>(i));
        if (layout === null) {
            continue;
        }
        const id = layout.form.external;
        if (id !== null && seen.insert(id)) {
            result.push(new ExternalType(program, id, layout));
        }
    }
    return move(result);
}

export function supplySourceClass(options: mut<CSharpOptions>, key: string, name: string): void {
    if (key.isEmpty() || qualified(name) === null || options.names.declarations.containsKey(key)) {
        invalidRange("Invalid source class binding");
    }
    options.names.declarations.set(key, name);
    options.names.declarations.markDisposable(key, false);
}

// This embedding contract requires callbacks on the current program
// thread only. It is not evidence for any other file or assembly.
export function supplySerialSource(
    program: Program,
    options: mut<CSharpOptions>,
    key: string,
    owner: string,
    member: string,
): void {
    const path = qualified(owner);
    if (path === null || !identifier(member)) {
        invalidRange("Invalid source binding");
    }
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const row = program.external(new Id<ExternalKey>(i));
        if (row.rules.id !== key) {
            continue;
        }
        const index = options.names.suppliers.len();
        supply(options.names, row, path, owner + ".cs", sourceMember(program, row, member));
        options.names.suppliers[index].serialCallbacks = true;
        return;
    }
    invalidRange("Unknown external ID");
}
