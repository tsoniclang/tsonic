// Part 24 §2. One checked factory and one ordinal space for this build.
import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { TextIndex } from "../../../base/text/text-index.js";
import { ordinaryForm } from "../../../core/bodies/function.js";
import { neverFails } from "../../../core/bodies/verified.js";
import type { ExternalKey, InstanceId } from "../../../core/storage/key.js";
import type { ClassLayout } from "../../../core/storage/layout.js";
import { type borrow, move, type owned, type uint32 } from "../../../platform/core.js";
import { kindAbsence, kindBoolean, kindInt32, kindString, kindUnion } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import { runtimeFunction } from "./providers.js";
import { optionalPayload } from "../../types/type-contents.js";

export class FailurePlan {
    readonly factory: InstanceId;
    readonly report: TypeId;
    readonly detail: TypeId;
    private readonly ids: IdList<TypeRow>;
    private readonly names: TextIndex;

    constructor(factory: InstanceId, report: TypeId, detail: TypeId, ids: owned<IdList<TypeRow>>, names: owned<TextIndex>) {
        this.factory = factory;
        this.report = report;
        this.detail = detail;
        this.ids = move(ids);
        this.names = move(names);
    }

    count(): uint32 { return this.ids.count(); }
    kind(index: uint32): TypeId { return this.ids.at(index); }
    name(index: uint32): string { return this.names.key(index); }
}

function value(layout: ClassLayout, count: uint32): boolean {
    return layout.fields.count === count && !layout.form.reference && layout.form.external === null && !layout.requiresFinish;
}

function member(program: Program, layout: ClassLayout, index: uint32, name: string, frozen: boolean): TypeId | null {
    const field = program.field(program.at(layout.fields, index));
    if (field.name !== name || field.restricted || field.frozen !== frozen || !field.content.owned()) return null;
    return field.type;
}

function codeType(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion) || program.types.alternativeCount(type) !== 3) return false;
    let absent = false;
    let number = false;
    let text = false;
    for (let i: uint32 = 0; i < 3; i += 1) {
        const arm = program.types.kind(program.types.alternative(type, i));
        if (arm.same(kindAbsence)) absent = true;
        if (arm.same(kindInt32)) number = true;
        if (arm.same(kindString)) text = true;
    }
    return absent && number && text;
}

function kindsOf(program: Program, detail: TypeId): TypeId | null {
    const type = optionalPayload(program, detail);
    if (type === null) return null;
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout === null || !value(layout, 2)) return null;
    const kinds = member(program, layout, 0, "kind", true);
    const code = member(program, layout, 1, "nativeCode", true);
    if (kinds === null || code === null || !codeType(program, code)) return null;
    if (!program.types.kind(kinds).same(kindUnion) || program.types.open(kinds)) return null;
    return kinds;
}

function checked(program: Program, id: InstanceId): FailurePlan | null {
    const source = program.instance(id);
    if (program.kernels.deviceOnly(id.position) || !source.form.same(ordinaryForm) || !source.code.effect().same(neverFails)) return null;
    const signature = source.signature;
    if (signature.receiver || signature.inputs.count !== 3 || !signature.content.owned()) return null;
    const layout: borrow<ClassLayout | null> = program.classLayout(signature.result);
    if (layout === null || !value(layout, 4)) return null;
    const text = member(program, layout, 0, "text", true);
    const place = member(program, layout, 1, "place", true);
    const offered = member(program, layout, 2, "offered", false);
    const detail = member(program, layout, 3, "detail", true);
    if (text === null || place === null || offered === null || detail === null) return null;
    if (!text.same(place) || !program.types.kind(text).same(kindString) || !program.types.kind(offered).same(kindBoolean)) return null;
    for (let i: uint32 = 0; i < 3; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        if (!input.content.read() || !input.type.same(i === 2 ? detail : text)) return null;
    }
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const external = program.external(new Id<ExternalKey>(i));
        if ((external.rules.effects.runtime ?? "") === "failure.detail" && !external.signature.result.same(detail)) return null;
    }
    const kinds = kindsOf(program, detail);
    if (kinds === null) return null;
    const count = program.types.alternativeCount(kinds);
    let names = new TextIndex(count);
    let ids = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const arm = program.types.alternative(kinds, i);
        const item: borrow<ClassLayout | null> = program.classLayout(arm);
        if (item === null || !value(item, 0) || names.lookup(item.name) !== null || names.intern(item.name) === null) return null;
        ids.append(arm);
    }
    return new FailurePlan(id, signature.result, detail, move(ids), move(names));
}

export function failurePlan(program: Program, instance: string, module: string, exported: string): FailurePlan | null {
    const found = runtimeFunction(program, instance, module, exported);
    if (found === null) return null;
    return checked(program, found);
}
