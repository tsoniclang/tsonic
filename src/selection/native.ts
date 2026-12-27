import { structPath } from "../layout/class.js";
import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { ClassLayout } from "@core/storage/layout";
import { type borrow, type ImplicitlyCopyable, move, type uint32 } from "@platform/core";
import { appendRow, createList, type List } from "@platform/list";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { kindArray, kindCallable, kindList } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { pointer } from "../layout/loan.js";
import { scalarType } from "../layout/shape.js";
import { concat, decimal } from "../platform/format.js";

function nativeName(program: Program, type: TypeId): string {
    const kind = program.types.kind(type);
    if (kind.same(kindArray)) {
        const size = program.types.size(program.types.extent(type));
        if (size === null) return "";
        const item = nativeName(program, program.types.argument(type, 0));
        if (item === "") return "";
        if (size === 0) return concat("tsonic_runtime::Empty<", concat(item, ">"));
        return concat(concat("[", item), concat("; ", concat(decimal(size), "]")));
    }
    if (kind.same(kindList)) {
        const item = nativeName(program, program.types.argument(type, 0));
        return item === "" ? "" : concat("Vec<", concat(item, ">"));
    }
    const layout: borrow<ClassLayout | null> = program.rows.classLayout(type);
    if (layout !== null && layout.form.external === null) return structPath(type);
    const scalar = scalarType(kind);
    return scalar === null ? "" : scalar.name;
}

export class ExternalInput implements ImplicitlyCopyable {
    readonly convention: string;
    readonly type: string;
    readonly callback: boolean;
    readonly listOfCallbacks: boolean;

    constructor(program: Program, type: TypeId, content: PassingMode) {
        this.convention = pointer(program, type, content, null) ? (content.mutable() ? "&mut" : "&") : "value";
        this.type = nativeName(program, type);
        const kind = program.types.kind(type);
        this.callback = kind.same(kindCallable);
        this.listOfCallbacks = kind.same(kindList) && program.types.kind(program.types.argument(type, 0)).same(kindCallable);
    }
}

export class ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    readonly method: boolean;
    readonly fails: boolean;
    inputs: List<ExternalInput>;
    readonly result: ExternalInput;

    constructor(program: Program, external: External) {
        const module = program.rows.modules.at(external.module);
        const signature = external.signature;
        this.id = external.rules.id;
        this.instance = module.packageInstance;
        this.source = module.name;
        this.start = program.site(external.origin).start;
        this.name = external.name;
        this.method = signature.receiver;
        this.fails = external.rules.effects.mayFail;
        this.inputs = createList<ExternalInput>();
        for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
            const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, i));
            appendRow(this.inputs, new ExternalInput(program, input.type, input.content));
        }
        this.result = new ExternalInput(program, signature.result, signature.content);
    }
}

export class ExternalType implements ImplicitlyCopyable {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    readonly parameters: uint32;
    readonly identity: boolean;

    constructor(program: Program, id: string, layout: ClassLayout) {
        const site = program.site(layout.origin);
        const module = program.rows.modules.at(site.module);
        this.id = id;
        this.instance = module.packageInstance;
        this.source = module.name;
        this.start = site.start;
        this.name = layout.name;
        this.parameters = program.types.argumentCount(layout.type);
        this.identity = layout.form.compares;
    }
}

export function externalSites(program: Program): List<ExternalSite> {
    let result = createList<ExternalSite>();
    for (let i: uint32 = 0; i < program.rows.externals.count(); i += 1) {
        appendRow(result, new ExternalSite(program, program.rows.externals.at(new Id<ExternalKey>(i))));
    }
    return move(result);
}

export function externalTypes(program: Program): List<ExternalType> {
    let result = createList<ExternalType>();
    for (let i: uint32 = 0; i < program.rows.classes.count(); i += 1) {
        const layout = program.rows.classes.at(new Id<ClassLayout>(i));
        const id = layout.form.external;
        if (id !== null) appendRow(result, new ExternalType(program, id, layout));
    }
    return move(result);
}
