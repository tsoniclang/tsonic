// Lowering §24.1. Select a private implementation through shared requests.
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { ordinaryForm } from "@core/bodies/function";
import { neverFails } from "@core/bodies/verified";
import { BuiltInTarget, Call } from "@core/operations/call";
import type { OperationRow } from "@core/operations/operation";
import type { ExternalKey, InstanceId } from "@core/storage/key";
import type { ClassLayout } from "@core/storage/layout";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { ProviderIssue } from "@program/targets/selection/cycles";
import { Providers, type ProviderPlan } from "@program/targets/selection/providers";
import { optionalPayload } from "@program/types/type-contents";
import { builtError } from "@types/builtins/operations";
import { kindAbsence, kindBoolean, kindInt32, kindString, kindUnion, produces } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../platform/format.js";

// Supplied by the installed runtime after private import resolution.
export class ReportSource implements ImplicitlyCopyable {
    readonly instance: string;
    readonly module: string;
    readonly exported: string;

    constructor(instance: string, module: string, exported: string) {
        this.instance = instance;
        this.module = module;
        this.exported = exported;
    }

    resolve(program: Program): InstanceId | null {
        let found: InstanceId | null = null;
        for (let i: uint32 = 0; i < program.runtimeFunctions(); i += 1) {
            const candidate = program.runtimeFunction(i);
            const owner = program.module(candidate.root);
            if (owner.packageInstance !== this.instance || owner.name !== this.module || candidate.name !== this.exported) continue;
            if (found !== null && !found.same(candidate.instance)) return null;
            found = candidate.instance;
        }
        return found;
    }
}

function field(program: Program, layout: ClassLayout, index: uint32, name: string): TypeId | null {
    const value = program.field(program.at(layout.fields, index));
    if (value.restricted || value.name !== name || value.frozen === (name === "offered")) return null;
    return value.type;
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

function kinds(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion) || program.types.open(type)) return false;
    for (let i: uint32 = 0; i < program.types.alternativeCount(type); i += 1) {
        const arm = program.types.alternative(type, i);
        const layout: borrow<ClassLayout | null> = program.classLayout(arm);
        if (layout === null || layout.form.reference || layout.form.external !== null || layout.fields.count !== 0) return false;
    }
    return true;
}

function detailType(program: Program, type: TypeId): boolean {
    const payload = optionalPayload(program, type);
    if (payload === null) return false;
    const layout: borrow<ClassLayout | null> = program.classLayout(payload);
    if (layout === null || layout.form.reference || layout.form.external !== null || layout.fields.count !== 2) return false;
    const kind = field(program, layout, 0, "kind");
    const code = field(program, layout, 1, "nativeCode");
    return kind !== null && code !== null && kinds(program, kind) && codeType(program, code);
}

function factoryType(program: Program, id: InstanceId): boolean {
    const factory = program.instance(id);
    if (!factory.form.same(ordinaryForm) || !factory.code.effect().same(neverFails)) return false;
    const signature = factory.signature;
    if (signature.receiver || signature.inputs.count !== 3 || !signature.content.owned()) return false;
    const layout: borrow<ClassLayout | null> = program.classLayout(signature.result);
    if (layout === null || layout.form.reference || layout.form.external !== null || layout.fields.count !== 4) return false;
    const text = field(program, layout, 0, "text");
    const place = field(program, layout, 1, "place");
    const offered = field(program, layout, 2, "offered");
    const detail = field(program, layout, 3, "detail");
    if (text === null || place === null || offered === null || detail === null) return false;
    if (!text.same(place) || !program.types.kind(text).same(kindString) || !program.types.kind(offered).same(kindBoolean)) return false;
    for (let i: uint32 = 0; i < 3; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        if (!input.content.read() || !input.type.same(i === 2 ? detail : text)) return false;
    }
    return detailType(program, detail);
}

export class ReportRequests {
    providers: Providers;
    private readonly factory: InstanceId;
    private requests: List<uint32>;

    constructor(program: Program, factory: InstanceId) {
        this.providers = new Providers();
        this.factory = factory;
        this.requests = createList<uint32>();
        this.externalSites(program);
        const bodies = new BodyList(program);
        for (let i: uint32 = 0; i < bodies.count; i += 1) {
            this.constructions(i, bodies.code(program, i).body);
        }
    }

    private externalSites(this: mut<ReportRequests>, program: Program): void {
        for (let i: uint32 = 0; i < program.externals(); i += 1) {
            const id = new Id<ExternalKey>(i);
            const row = program.external(id);
            const effects = row.rules.effects;
            const delayed = produces(program.types.kind(row.signature.result));
            if (!effects.mayFail && !(delayed && (effects.executionMayFail || effects.closeMayFail))) continue;
            const request = this.providers.adapter(id, this.factory);
            appendRow(this.requests, request);
        }
    }

    private constructions(this: mut<ReportRequests>, index: uint32, body: Body): void {
        for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
            const id = new Id<OperationRow>(i);
            const operation = body.row(id).operation;
            if (!is<Call>(operation)) continue;
            const target = operation.target;
            if (!is<BuiltInTarget>(target) || !target.operation.same(builtError)) continue;
            const request = this.providers.operation(index, id, this.factory);
            appendRow(this.requests, request);
        }
    }

    check(program: Program, plan: ProviderPlan): Refusal | null {
        let checked = false;
        for (let i: uint32 = 0; i < rowCount(this.requests); i += 1) {
            const use = plan.get(rowAt(this.requests, i));
            if (use === null) continue;
            if (!use.source.same(this.factory) || (!checked && !factoryType(program, use.source))) {
                return new Refusal("MOJO_LINK", "Incompatible failure report factory", siteOf(program, use.site.origin));
            }
            checked = true;
        }
        return null;
    }
}

export function providerProblem(program: Program, problem: ProviderIssue): Refusal {
    let message = concat("Failure provider: ", problem.reason);
    for (let i: uint32 = 0; i < rowCount(problem.uses); i += 1) {
        const site = siteOf(program, rowAt(problem.uses, i).site.origin);
        message = concat(concat(message, " -> "), concat(concat(site.source, "@"), decimal(site.start)));
    }
    const first = rowCount(problem.uses) === 0 ? null : siteOf(program, rowAt(problem.uses, 0).site.origin);
    return new Refusal("MOJO_LINK", message, first);
}
