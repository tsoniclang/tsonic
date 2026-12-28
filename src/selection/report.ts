import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { ordinaryForm } from "@core/bodies/function";
import { neverFails } from "@core/bodies/verified";
import { BuiltInTarget, Call } from "@core/operations/call";
import type { OperationRow } from "@core/operations/operation";
import type { ExternalKey, InstanceId } from "@core/storage/key";
import type { ClassLayout } from "@core/storage/layout";
import { type borrow, is, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { Providers } from "@program/targets/selection/providers";
import type { Selection } from "@program/targets/selection/selection";
import { optionalPayload } from "@program/types/type-contents";
import { builtError } from "@types/builtins/operations";
import { kindBoolean, kindString } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

export class ReportSource implements ImplicitlyCopyable {
    readonly instance: string;
    readonly module: string;

    constructor(instance: string, module: string) {
        this.instance = instance;
        this.module = module;
    }
}

export class Report implements ImplicitlyCopyable {
    readonly factory: InstanceId;
    readonly type: TypeId;
    readonly detail: TypeId;

    constructor(factory: InstanceId, type: TypeId, detail: TypeId) {
        this.factory = factory;
        this.type = type;
        this.detail = detail;
    }
}

function factoryOf(program: Program, source: ReportSource): InstanceId | null {
    let found: InstanceId | null = null;
    for (let i: uint32 = 0; i < program.runtimeFunctions(); i += 1) {
        const row = program.runtimeFunction(i);
        const module = program.module(row.root);
        if (module.packageInstance !== source.instance || module.name !== source.module) continue;
        if (row.name !== "makeReport") continue;
        if (found !== null) return null;
        found = row.instance;
    }
    return found;
}

function field(program: Program, layout: ClassLayout, index: uint32, name: string): TypeId | null {
    const row = program.field(program.at(layout.fields, index));
    if (row.name !== name || row.restricted || row.frozen === (name === "offered")) return null;
    return row.type;
}

function checked(program: Program, factory: InstanceId): Report | null {
    const instance = program.instance(factory);
    if (!instance.form.same(ordinaryForm) || !instance.code.effect().same(neverFails)) return null;
    const signature = instance.signature;
    if (signature.receiver || signature.inputs.count !== 3 || !signature.content.owned()) return null;
    const layout: borrow<ClassLayout | null> = program.classLayout(signature.result);
    if (layout === null || layout.form.external !== null || layout.form.reference || layout.fields.count !== 4) return null;
    const text = field(program, layout, 0, "text");
    const place = field(program, layout, 1, "place");
    const offered = field(program, layout, 2, "offered");
    const detail = field(program, layout, 3, "detail");
    if (text === null || place === null || offered === null || detail === null) return null;
    if (!text.same(place) || !program.types.kind(text).same(kindString)) return null;
    if (!program.types.kind(offered).same(kindBoolean)) return null;
    for (let i: uint32 = 0; i < 3; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        if (!input.content.read() || !input.type.same(i === 2 ? detail : text)) return null;
    }
    const payload = optionalPayload(program, detail);
    if (payload === null) return null;
    const host: borrow<ClassLayout | null> = program.classLayout(payload);
    if (host === null || host.fields.count !== 2 || host.form.external !== null || host.form.reference) return null;
    if (field(program, host, 0, "kind") === null || field(program, host, 1, "nativeCode") === null) return null;
    return new Report(factory, signature.result, payload);
}

function invalid(): Refusal {
    return new Refusal("RUST_LINK", "Expected the checked common failure factory and its record layout", null);
}

export class Reports {
    requests: Providers;
    private sites: List<uint32>;
    private factory: InstanceId | null;

    constructor() {
        this.requests = new Providers();
        this.sites = createList<uint32>();
        this.factory = null;
    }

    request(this: mut<Reports>, program: Program, source: ReportSource | null): Refusal | null {
        if (source === null) return null;
        const factory = factoryOf(program, source);
        if (factory === null) return invalid();
        this.factory = factory;
        for (let i: uint32 = 0; i < program.externals(); i += 1) {
            const id = new Id<ExternalKey>(i);
            const effects = program.external(id).rules.effects;
            if (effects.mayFail || effects.executionMayFail) {
                appendRow(this.sites, this.requests.adapter(id, factory));
            }
        }
        const bodies = new BodyList(program);
        for (let b: uint32 = 0; b < bodies.count; b += 1) {
            const body: borrow<Body> = bodies.code(program, b).body;
            for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
                const id = new Id<OperationRow>(i);
                const row = body.row(id).operation;
                if (!is<Call>(row)) continue;
                const target = row.target;
                if (is<BuiltInTarget>(target) && target.operation.same(builtError)) {
                    appendRow(this.sites, this.requests.operation(b, id, factory));
                }
            }
        }
        return null;
    }

    selected(program: Program, selection: Selection): Report | Refusal | null {
        let reached = false;
        const factory = this.factory;
        for (let i: uint32 = 0; i < rowCount(this.sites); i += 1) {
            const use = selection.providers.get(rowAt(this.sites, i));
            if (use === null) continue;
            const source = use.source;
            if (source === null || factory === null || !factory.same(source)) return invalid();
            reached = true;
        }
        if (!reached || factory === null) return null;
        const report = checked(program, factory);
        if (report === null) return invalid();
        return report;
    }
}
