import { OpenNumber } from "../../types/builtins/open-numbers.js";
import { Specialization as BodySpecialization } from "../../instances/occurrences.js";
import { type Step, stepType } from "../../core/storage/place.js";
import type { Slot } from "../../core/storage/slot.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { Ways } from "../../core/bodies/ways.js";
import { Projected } from "./pending.js";
import { answerKey } from "../projection/answers.js";
import { IdList } from "../../base/identity/list.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import { Call as InvocationNode, Literal, type ExpressionKind } from "../../core/bodies/expressions.js";
import { type Child, type ExpressionRow, type Pause, OpenScalar, type OpenQuotation } from "../../core/bodies/links.js";
import { Call, CopyTarget, type Target, type EvaluationTarget, RequirementTarget } from "../../core/operations/call.js";
import {
    type Body,
    type Branch,
    type PhaseShift,
    TemplatePositions,
    TemplateTypes,
    CalculationSite,
    TypeIdentity,
} from "../../core/bodies/body.js";
import {
    AbsentConstant,
    CallableConstant,
    type Constant,
    ScalarConstant,
    storedType,
    TextConstant,
    TypeKeyConstant,
    StaticConstant,
} from "../../core/storage/constant.js";
import type { BodyRows } from "../../core/bodies/body.js";
import {
    type ClosureKey,
    DeliveryKey,
    type ExternalId,
    ExternalKey,
    type InstanceId,
    InstanceKey,
    OverloadKey,
    RequirementKey,
    ModuleConstantKey,
} from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import type { Place } from "../../core/storage/place.js";
import type { Run, DirectRows } from "../../core/storage/run.js";
import { chargeSpecialization } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { checks, Dimensions } from "../../instances/checks.js";
import { ProjectedCall, Relocation } from "../../instances/relocate.js";
import { type ProjectedWitness, type SelectedWitness, witness } from "../../instances/witnesses.js";
import { SharedFields, type Shapes } from "../../instances/shared-fields.js";
import { substitute } from "../../instances/substitute.js";
import type { Code, CallSite, DeclaredUse, CopyUse, Part, References, RequirementUse } from "../../instances/part.js";
import { Conversion, type Template } from "../../instances/template.js";
import { Arrows } from "../../lowering/expressions/closures.js";
import type { Quotation } from "../../types/formation/quotations.js";
import {
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type owned,
    type borrow,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Asked } from "../../signatures/descriptions/described.js";
import { shapeField } from "../../signatures/relations/shapes.js";
import type { Specialization } from "../../signatures/headers/specialize.js";
import type { Span } from "../../source/span.js";
import type { Types } from "../../types/formation/formation.js";
import { BaseProjection, noArguments, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { kindUnion, kindVoid } from "../../types/domains/domains.js";
import { Selected } from "../../typing/rows/targets.js";
import { bind, Methods, NestedCalls, ObservedCall, CallProjection, signature } from "../projection/applications.js";
import { Decisions } from "../projection/decisions.js";
import type { Demand } from "./demand.js";
import { Externals } from "../rows/externals.js";
import { Deliveries } from "../projection/deliveries.js";
import { DimensionSites } from "./sites.js";

// The layouts of an instance are complete, so all types of fields are there.
class ClosedShapes implements Shapes {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly headers: borrow<Headers, headers>;

    constructor(bindings: Bindings, headers: Headers) {
        this.bindings = bindings;
        this.headers = headers;
    }

    field(type: TypeId, name: string, content: TypeId): uint32 | null {
        const field = shapeField(this.bindings, this.headers, type, name);
        return field === null || !field.type.same(content) ? null : field.position;
    }
}

// A declared function among those with a body and those without one.
function functionOf(target: InstanceId | ExternalId): uint32 {
    return is<Id<ExternalKey>>(target) ? target.position * 2 + 1 : target.position * 2;
}

// What the templates of one graph share. An application here can be open.
export class Shared {
    applications: Table<InstanceKey, InstanceKey>;
    constants: Arena<Constant>;
    arrows: Arrows;
    conversions: List<Conversion>;
    externals: Externals;
    deliveries: Deliveries;

    constructor() {
        this.applications = new Table<InstanceKey, InstanceKey>();
        this.constants = new Arena<Constant>();
        this.arrows = new Arrows(0);
        this.conversions = createList<Conversion>();
        this.externals = new Externals();
        this.deliveries = new Deliveries();
    }
}

export function origins(shared: Shared, code: Code, whole: Body, path: uint32, headers: Headers): TemplateTypes {
    const types: borrow<Types> = headers.types();
    const body: borrow<Body> = code.body;
    let choices = createList<Branch>();
    for (let i: uint32 = 0; i < rowCount(code.choices); i += 1) {
        appendRow(choices, rowAt(code.choices, i));
    }
    let steps = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < body.rows.steps.count(); i += 1) {
        steps.append(stepType(body.step(new Id<Step>(i))));
    }
    let slots = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < body.rows.slots.count(); i += 1) {
        slots.append(body.rows.slots.at(new Id<Slot>(i)).type);
    }
    let declared = new IdList<TypeRow>();
    let calculations = createList<CalculationSite>();
    let identities = createList<TypeIdentity>();
    let calls = createList<InstanceKey | RequirementKey | OverloadKey | null>();
    const expressions: borrow<List<ExpressionRow>> = body.structure().expressions;
    for (let i: uint32 = 0; i < rowCount(expressions); i += 1) {
        declared.append(rowAt(expressions, i).type);
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
            expressions,
            i,
        ).kind;
        if (is<OpenScalar>(kind)) {
            const right = kind.right;
            const type = right === null ? null : rowAt(expressions, right.expression.position).type;
            appendRow(calculations, new CalculationSite(i, kind.operation.type, kind.operation, type));
        }
        if (is<Literal>(kind)) {
            const value = shared.constants.at(kind.constant);
            if (is<OpenNumber>(value)) {
                appendRow(calculations, new CalculationSite(i, value.type, null, null));
            } else if (is<StaticConstant>(value)) {
                appendRow(calculations, new CalculationSite(i, value.term, null, null));
            }
            if (is<TypeKeyConstant>(value) && types.open(value.subject)) {
                appendRow(identities, new TypeIdentity(i, value.subject));
            }
        }
        const key = is<InvocationNode<Child, Target>>(kind) ? kind.target : null;
        if (is<CopyTarget>(key)) {
            appendRow<InstanceKey | RequirementKey | OverloadKey | null>(
                calls,
                !key.converting && types.open(key.type) ? new InstanceKey(null, key.type, noArguments, null) : null,
            );
            continue;
        }
        if (is<RequirementTarget>(key)) {
            const head = key.head;
            if (is<Id<TypeRow>>(head)) {
                appendRow<InstanceKey | RequirementKey | OverloadKey | null>(
                    calls,
                    new RequirementKey(key.owner, head, key.requirement, key.actuals, key.signature),
                );
            } else {
                const inputs = headers.scalarCalls().parameters(head, key.signature);
                if (inputs === null || inputs.count === 0) {
                    throw new Error("Missing overload parameters for a scalar family");
                }
                const parameter = types.argument(inputs, 0);
                const projection = types.at(parameter).shape;
                const subject = is<BaseProjection>(projection) ? projection.subject : parameter;
                appendRow<InstanceKey | RequirementKey | OverloadKey | null>(
                    calls,
                    new OverloadKey(subject, head, key.requirement, inputs, key.signature),
                );
            }
            continue;
        }
        appendRow<InstanceKey | RequirementKey | OverloadKey | null>(
            calls,
            is<Id<InstanceKey>>(key)
                ? shared.applications.at(key)
                : is<Id<ExternalKey>>(key)
                  ? shared.externals.at(key)
                  : null,
        );
    }
    const positions: borrow<TemplatePositions | null> = code.positions;
    const owner = whole.rows.owner;
    if ((positions === null ? body.rows.owner.serial : positions.owner.serial) !== owner.serial) {
        throw new Error("Missing selection plan for template path");
    }
    let template = new TemplateTypes(
        body,
        path,
        move(choices),
        move(steps),
        move(slots),
        move(declared),
        positions === null
            ? new TemplatePositions(
                  owner,
                  createList<PhaseShift>(),
                  null,
                  null,
                  null,
                  null,
                  rowCount(whole.structure().statements),
                  rowCount(whole.structure().bindings),
              )
            : positions.copy(),
    );
    template.identities = move(identities);
    template.calculations = move(calculations);
    template.calls = move(calls);
    return move(template);
}

// Writes what one application contains of a template.
class Filling {
    private readonly part: borrow<Part, part>;
    private readonly shared: borrow<Shared, shared>;
    private readonly site: Span;
    private readonly owner: DeclarationId;

    constructor(part: Part, shared: Shared, site: Span, owner: DeclarationId) {
        this.part = part;
        this.shared = shared;
        this.site = site;
        this.owner = owner;
    }

    // The call in the template.
    private place(demand: Demand, origin: Origin | null): Span {
        return origin === null ? this.site : demand.span(origin.node);
    }

    private projected(
        headers: mut<Headers>,
        bindings: Bindings,
        key: InstanceKey,
        site: CallSite | null,
        reports: mut<Reports>,
    ): CallProjection | null {
        if (site === null) {
            return new CallProjection(key, false, null);
        }
        const rows: borrow<BodyRows> = this.part.body(site.body).rows;
        const row = rows.operations.at(site.operation);
        const call = row.operation;
        if (!is<Call>(call)) {
            throw new Error("Expected observed call");
        }
        return new ObservedCall(bindings, rows, call, row.origin.node, this.site).project(headers, key, reports);
    }

    private prepared(
        types: Types,
        map: mut<Relocation>,
        site: CallSite,
        projection: CallProjection,
        target: InstanceId | ExternalId,
    ): void {
        const rows: borrow<BodyRows> = this.part.body(site.body).rows;
        const op = rows.operations.at(site.operation).operation;
        if (!is<Call>(op)) {
            throw new Error("Expected retained invocation");
        }
        map.select(site.body, site.operation.position, new ProjectedCall(target, projection.widen));
        for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
            const id = rows.pool.at(op.inputs, i);
            const binder = rows.binder(id);
            const slot = rows.taken.at(id);
            if (binder === null || !is<Id<Slot>>(slot)) {
                continue;
            }
            const type = types.argument(projection.key.actuals, binder);
            if (!map.type(rows.slots.at(slot).type).same(type)) {
                map.prepare(site.body, slot.position, type);
            }
        }
    }

    private calls(
        headers: mut<Headers>,
        nested: NestedCalls,
        demand: mut<Demand>,
        map: mut<Relocation>,
        reports: mut<Reports>,
    ): boolean {
        const calls: borrow<List<DeclaredUse>> = this.part.references.calls;
        for (let i: uint32 = 0; i < rowCount(calls); i += 1) {
            const use: DeclaredUse = rowAt(calls, i);
            const id = use.target;
            // The two Id specializations occupy different union arms. Select the
            // payload before reading its position in the corresponding table.
            const position = is<Id<InstanceKey>>(id) ? id.position : id.position;
            const observed = use.observed;
            const defined = is<Id<InstanceKey>>(id);
            if (
                observed === null &&
                (defined ? map.targets.lookup(position, 0) : map.externals.lookup(position, 0)) !== null
            ) {
                continue;
            }
            const template = is<Id<InstanceKey>>(id) ? this.shared.applications.at(id) : this.shared.externals.at(id);
            const ordinary = nested.project(headers, template, reports);
            if (ordinary === null) {
                return false;
            }
            const projected = this.projected(headers, demand.bindings, ordinary, observed, reports);
            if (projected === null) {
                return false;
            }
            const key = projected.key;
            if (key.actuals.open || (key.owner !== null && headers.types().open(key.owner))) {
                throw new Error("Open application in a closed body");
            }
            const place = this.place(demand, use.origin);
            const target: InstanceId | ExternalId | null = defined
                ? demand.requestAt(key, this.site, place, reports)
                : this.external(headers, demand, key, use.origin, reports);
            if (target === null) {
                return false;
            }
            if (observed !== null && projected.changed) {
                this.prepared(headers.types(), map, observed, projected, target);
            } else if (is<Id<InstanceKey>>(target)) {
                map.targets.insert(position, 0, target.position);
            } else {
                map.externals.insert(position, 0, target.position);
            }
        }
        return true;
    }

    private external(
        headers: mut<Headers>,
        demand: mut<Demand>,
        key: InstanceKey,
        origin: Origin | null,
        reports: mut<Reports>,
    ): ExternalId | null {
        const header = signature(demand.bindings, headers, key, this.site, reports);
        if (header === null) {
            return null;
        }
        const written =
            origin === null || !demand.bindings.ofLanguage(key.declaration()) ? null : demand.span(origin.node);
        const selected = new Selected(key.declaration(), key.owner, key.actuals, header, null);
        return demand.external(headers, selected, new Asked(this.site, written), reports);
    }

    // False if the work is refused.
    private types(
        headers: mut<Headers>,
        context: Specialization,
        demand: mut<Demand>,
        map: mut<Relocation>,
        reports: mut<Reports>,
    ): boolean {
        const references: borrow<References> = this.part.references;
        let images: PairIndex | null = null;
        const count = references.types.count() + references.asked.count();
        if (!reports.admitWork(chargeSpecialization, count, this.site)) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const used = i < references.types.count();
            const type = used ? references.types.at(i) : references.asked.at(i - references.types.count());
            if (map.types.lookup(type.position, 0) !== null) {
                continue;
            }
            const result = context.project(headers, type, this.site, reports);
            if (result === null) {
                return false;
            }
            if (headers.types().open(result)) {
                throw new Error("Open type in a closed body");
            }
            map.types.insert(type.position, 0, result.position);
            if (headers.types().open(type) && headers.types().kind(type).same(kindUnion)) {
                const arms = headers.types().memberCount(type);
                if (!reports.admitWork(chargeSpecialization, arms, this.site)) {
                    return false;
                }
                if (images === null) {
                    images = new PairIndex();
                }
                for (let j: uint32 = 0; j < arms; j += 1) {
                    const arm = headers.types().member(type, j);
                    const image = context.project(headers, arm, this.site, reports);
                    if (image === null) {
                        return false;
                    }
                    images.insert(type.position, arm.position, image.position);
                }
            }
            if (used) {
                demand.layouts.include(headers, result);
            }
        }
        map.armImages = move(images);
        return true;
    }

    // The rows that all bodies of the group share.
    private share(
        types: Types,
        demand: mut<Demand>,
        map: mut<Relocation>,
        output: mut<ApplicationOutput>,
        source: uint32,
    ): PairIndex {
        const constants: borrow<IdList<Constant>> = this.part.references.constants;
        let functions = new PairIndex();
        for (let i: uint32 = 0; i < constants.count(); i += 1) {
            const id = constants.at(i);
            const row = this.shared.constants.at(id);
            if (is<CallableConstant>(row)) {
                functions.insert(functionOf(row.target), row.type.position, 0);
            }
            // The original template owns the position even when this application discarded an arm.
            const prior =
                is<ScalarConstant | TextConstant | AbsentConstant>(row) && !types.open(storedType(row))
                    ? output.literals.insert(source, id.position, output.constants.count())
                    : null;
            const position = prior === null ? output.constants.add(map.value(types, id, row)).position : prior;
            map.constants.insert(id.position, 0, position);
        }
        const closures: borrow<IdList<ClosureKey>> = this.part.closures;
        for (let i: uint32 = 0; i < closures.count(); i += 1) {
            const arrow = closures.at(i);
            map.closures.insert(arrow.position, 0, demand.arrows.first + demand.arrows.count());
            const row = this.shared.arrows.at(arrow);
            demand.arrows.add(row.node, map.type(row.type), row.suspension);
        }
        return move(functions);
    }

    // A declared function is a value in this application only if a constant of it is left.
    private convert(
        demand: mut<Demand>,
        map: Relocation,
        run: Run<Conversion, DirectRows>,
        functions: PairIndex,
    ): void {
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const row = rowAt(this.shared.conversions, run.first + i);
            if (functions.lookup(functionOf(row.target), row.type.position) === null) {
                continue;
            }
            appendRow(demand.conversions, new Conversion(map.declared(row.target), map.type(row.type), row.site));
        }
    }

    // What a requirement calls in this application.
    private supplier(
        demand: Demand,
        headers: mut<Headers>,
        context: Specialization,
        target: RequirementTarget,
        reports: mut<Reports>,
    ): ProjectedWitness | null {
        let methods = new Methods(demand.bindings, headers, context, this.site);
        return witness(methods, target, reports);
    }

    private implementation(
        headers: mut<Headers>,
        demand: mut<Demand>,
        key: ProjectedWitness,
        origin: Origin | null,
        reports: mut<Reports>,
    ): SelectedWitness | null {
        if (!is<InstanceKey>(key)) {
            return key;
        }
        const header = headers.at(key.declaration());
        if (is<CallableHeader>(header) && header.external !== null) {
            if (!demand.supplies(headers, key.declaration(), header, this.site, reports)) {
                return null;
            }
            return this.external(headers, demand, key, origin, reports);
        }
        const place = this.place(demand, origin);
        return demand.requestAt(key, this.site, place, reports);
    }

    private requirements(
        headers: mut<Headers>,
        context: Specialization,
        demand: mut<Demand>,
        map: mut<Relocation>,
        reports: mut<Reports>,
    ): boolean {
        const selected: borrow<List<RequirementUse>> = this.part.references.requirements;
        for (let i: uint32 = 0; i < rowCount(selected); i += 1) {
            const use: RequirementUse = rowAt(selected, i);
            const target = use.target;
            if (map.witnesses.lookup(target) !== null) {
                continue;
            }
            const key = this.supplier(demand, headers, context, target, reports);
            if (key === null) {
                return false;
            }
            const answer = this.implementation(headers, demand, key, use.origin, reports);
            if (answer === null) {
                return false;
            }
            map.witnesses.remember(target, answer);
        }
        return true;
    }

    // The slots of the bodies have all these types.
    private deliveries(
        headers: mut<Headers>,
        demand: mut<Demand>,
        map: mut<Relocation>,
        reports: mut<Reports>,
    ): boolean {
        const used: borrow<IdList<DeliveryKey>> = this.part.references.deliveries;
        for (let i: uint32 = 0; i < used.count(); i += 1) {
            const id = used.at(i);
            if (map.deliveries.lookup(id.position, 0) !== null) {
                continue;
            }
            const open = this.shared.deliveries.at(id);
            const key = new DeliveryKey(map.type(open.concrete), map.type(open.seen));
            if (key.concrete.same(key.seen)) {
                continue;
            }
            const claim = headers.shows(key.concrete, key.seen, this.site, reports);
            if (reports.stopped()) {
                return false;
            }
            if (claim === null) {
                throw new Error("Missing claim for an applied interface");
            }
            const closed = demand.deliver(headers, key, claim, this.site, reports);
            if (closed === null) {
                return false;
            }
            map.deliveries.insert(id.position, 0, closed.position);
        }
        return true;
    }

    // Reserves the functions that `code` made for this application. A private body has none.
    private functions(key: InstanceKey, demand: mut<Demand>, reports: mut<Reports>): boolean {
        const sites: borrow<List<EvaluationTarget>> = this.part.references.evaluations;
        for (let i: uint32 = 0; i < rowCount(sites); i += 1) {
            const target = rowAt(sites, i);
            const found = target.made ? demand.answers.made.find(target.fragment, key) : null;
            if (found !== null && demand.request(found.key, this.site, reports) === null) {
                return false;
            }
        }
        return true;
    }

    private supplyMade(
        key: InstanceKey,
        demand: mut<Demand>,
        map: mut<Relocation>,
        target: EvaluationTarget,
        output: mut<Arena<Constant>>,
    ): void {
        const found = demand.answers.made.find(target.fragment, key);
        if (found === null || map.supplied(target)) {
            return;
        }
        const body = demand.required(found.key);
        map.supplyMade(target, body, output.add(new CallableConstant(found.form, body)));
        appendRow(demand.conversions, new Conversion(body, found.form, this.site));
    }

    private answers(key: InstanceKey, demand: mut<Demand>, map: mut<Relocation>, output: mut<Arena<Constant>>): void {
        const sites: borrow<List<EvaluationTarget>> = this.part.references.evaluations;
        for (let i: uint32 = 0; i < rowCount(sites); i += 1) {
            const target = rowAt(sites, i);
            if (target.made) {
                this.supplyMade(key, demand, map, target, output);
                continue;
            }
            const answer = demand.answers.at(target.fragment, answerKey(demand.bindings, target.fragment, key));
            if (is<Id<ModuleConstantKey>>(answer)) {
                map.supply(target, answer);
                const bits = demand.answers.number(answer.position);
                if (bits !== null) {
                    map.answered(target, bits);
                }
                continue;
            }
            map.supply(target, is<Id<Constant>>(answer) ? answer : output.add(answer));
            if (is<ScalarConstant>(answer)) {
                map.answered(target, answer.value.bits);
            }
        }
    }

    // The constants of the modules that a body reads, as far as they have a value already.
    private read(headers: Headers, rows: BodyRows, map: mut<Relocation>): void {
        for (let i: uint32 = 0; i < rows.places.count(); i += 1) {
            const root = rows.places.at(new Id<Place>(i)).root;
            if (!is<Id<ModuleConstantKey>>(root)) {
                continue;
            }
            const bits = headers.scalar(root.position);
            if (bits !== null) {
                map.evaluated(root, bits);
            }
        }
    }

    private copies(headers: mut<Headers>, demand: mut<Demand>, map: mut<Relocation>, reports: mut<Reports>): boolean {
        const copies: borrow<List<CopyUse>> = this.part.references.copies;
        for (let i: uint32 = 0; i < rowCount(copies); i += 1) {
            const use = rowAt(copies, i);
            const closed = map.type(use.type);
            const type = use.list ? headers.types().argument(closed, 0) : closed;
            if (!demand.copy(headers, type, use.converting, use.origin.node, reports)) {
                return false;
            }
            const target = demand.followed.clones.at(type, use.converting);
            map.copies.insert(type.position, use.converting ? 1 : 0, target === null ? 0 : target.position + 1);
        }
        return true;
    }

    // The ids of all that the bodies name. Null if the work is refused.
    relocate(
        headers: mut<Headers>,
        key: InstanceKey,
        context: Specialization,
        demand: mut<Demand>,
        reports: mut<Reports>,
    ): Relocation | null {
        let map = new Relocation();
        if (!this.functions(key, demand, reports)) {
            return null;
        }
        if (!this.types(headers, context, demand, map, reports)) {
            return null;
        }
        if (!this.copies(headers, demand, map, reports)) {
            return null;
        }
        if (!this.calls(headers, new NestedCalls(context, key.quotes, this.site), demand, map, reports)) {
            return null;
        }
        if (!this.requirements(headers, context, demand, map, reports)) {
            return null;
        }
        return this.deliveries(headers, demand, map, reports) ? move(map) : null;
    }

    supply(
        headers: Headers,
        application: Application,
        demand: mut<Demand>,
        map: mut<Relocation>,
        output: mut<ApplicationOutput>,
    ): void {
        const functions = this.share(headers.types(), demand, map, output, application.source);
        this.convert(demand, map, application.conversions, functions);
        this.answers(application.key, demand, map, output.constants);
    }

    // The open result of the function. A function without a result has none.
    private signature(headers: Headers): TypeId | null {
        const header = headers.at(this.owner);
        if (!is<CallableHeader>(header)) {
            return null;
        }
        const types: borrow<Types> = headers.types();
        const result = types.resultType(header.signature);
        return types.kind(result).same(kindVoid) ? null : result;
    }

    // Null after a finding or if the work is refused.
    bodies(
        whole: Part,
        arms: owned<PairIndex | null>,
        headers: mut<Headers>,
        demand: Demand,
        map: mut<Relocation>,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): Projected | null {
        let images = move(arms);
        const sites = new DimensionSites(demand.bindings, demand.externals);
        const dimensions = new Dimensions(this.shared.constants, sites, this.site);
        let bodies = createList<Body>();
        let ways = createList<Ways>();
        let valid = true;
        let path: uint32 = 0;
        let missing = false;
        for (let i: uint32 = 0; i < this.part.count(); i += 1) {
            const body = this.part.body(i);
            if (!reports.admitWork(chargeSpecialization, body.rows.operations.count(), this.site)) {
                return null;
            }
            const arrow = i === 0 ? null : this.part.closures.at(i - 1);
            if (arrow !== null) {
                // Both selections preserve order but either can leave gaps in the original keys.
                while (path < whole.closures.count() && !whole.closures.at(path).same(arrow)) {
                    path += 1;
                }
                if (path === whole.closures.count()) {
                    throw new Error("Arrow outside of its template");
                }
                path += 1;
            }
            map.begin(arrow, i);
            this.read(headers, body.rows, map);
            if (checks(headers.editTypes(), body.rows, map, dimensions, reports)) {
                const shapes = new ClosedShapes(demand.bindings, headers);
                let selected = new Ways();
                const fields = new SharedFields(headers.types(), shapes);
                const code = this.part.code(i);
                let template = origins(this.shared, code, whole.body(path), path, headers);
                if (i === 0) {
                    template.signature = this.signature(headers);
                    template.armImages = move(images);
                    images = null;
                }
                const change = new BodySpecialization(fields, map);
                const closed = substitute(change, code, move(template), selected, stamps);
                if (closed.rows.template === null) {
                    missing = true;
                }
                appendRow(bodies, move(closed));
                appendRow(ways, move(selected));
            } else {
                valid = false;
            }
            if (reports.stopped()) {
                return null;
            }
        }
        if (!valid) {
            return null;
        }
        const omissions = map.omissions();
        if (missing !== (omissions !== 0)) {
            throw new Error("Inconsistent template correspondence after substitution");
        }
        return new Projected(move(bodies), move(ways), omissions);
    }
}

class Application implements ImplicitlyCopyable {
    readonly key: InstanceKey;
    readonly conversions: Run<Conversion, DirectRows>;
    readonly source: uint32;

    constructor(key: InstanceKey, template: Template) {
        this.key = key;
        this.conversions = template.range.conversions;
        this.source = template.whole.body(0).rows.owner.serial;
    }
}

export class ApplicationOutput {
    readonly index: uint32;
    constants: mut<Arena<Constant>, constants>;
    literals: mut<PairIndex, literals>;

    constructor(index: uint32, constants: mut<Arena<Constant>>, literals: mut<PairIndex>) {
        this.index = index;
        this.constants = constants;
        this.literals = literals;
    }
}

export class Expansion {
    private readonly template: borrow<Template, template>;
    private readonly shared: borrow<Shared, shared>;
    private readonly site: Span;
    // What the application contains, if that is not the whole template.
    private own: Part | null;

    private stamps: mut<BodyStamps, stamps>;

    constructor(template: Template, shared: Shared, site: Span, stamps: mut<BodyStamps>) {
        this.stamps = stamps;
        this.template = template;
        this.shared = shared;
        this.site = site;
        this.own = null;
    }

    private part(): borrow<Part, this> {
        const own: borrow<Part | null> = this.own;
        return own === null ? this.template.whole : own;
    }

    // The requests of the application.
    requests(): borrow<List<EvaluationTarget>, this> {
        return this.part().references.evaluations;
    }

    // Reserves what the application needs. The tests are decided before that. Null after a finding or if the work is refused.
    reach(
        this: mut<Expansion>,
        headers: mut<Headers>,
        key: InstanceKey,
        demand: mut<Demand>,
        reports: mut<Reports>,
    ): Relocation | null {
        const context = bind(headers, key, this.site, reports);
        if (context === null) {
            return null;
        }
        const before = reports.findingCount();
        let decisions = new Decisions(demand.bindings, headers, context, this.site);
        this.own = this.template.part(decisions, this.shared.constants, reports, this.stamps);
        if (reports.stopped() || reports.findingCount() !== before) {
            return null;
        }
        const start = demand.layouts.count();
        demand.layouts.application(headers, key);
        const filling = new Filling(this.part(), this.shared, this.site, key.declaration());
        let map = filling.relocate(headers, key, context, demand, reports);
        return map !== null && demand.expand(headers, key.declaration(), start, reports) ? move(map) : null;
    }

    build(
        this: mut<Expansion>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        output: mut<ApplicationOutput>,
        reports: mut<Reports>,
    ): Projected | null {
        const key = demand.key(output.index);
        const reached = this.reach(headers, key, demand, reports);
        if (reached === null) {
            return null;
        }
        let map: Relocation = move(reached);
        const own: borrow<Part | null> = this.own;
        const part: borrow<Part> = own === null ? this.template.whole : own;
        const filling = new Filling(part, this.shared, this.site, key.declaration());
        const quotes = key.quotes;
        if (quotes !== null) {
            demand.quoted(headers, key, this.site, reports);
            for (let i: uint32 = 0; i < quotes.count; i += 1) {
                const input = headers.types().quoted.at(quotes, i);
                if (!is<Id<Quotation>>(input)) {
                    throw new Error("Unresolved quotation input in a closed application");
                }
                map.quotes.append(input);
            }
        }
        if (reports.stopped()) {
            return null;
        }
        filling.supply(headers, new Application(key, this.template), demand, map, output);
        const arms = move(map.armImages);
        map.armImages = null;
        let projected = filling.bodies(this.template.whole, move(arms), headers, demand, map, reports, this.stamps);
        if (reports.inspecting && projected !== null) {
            const empty = new PairIndex();
            projected.relocation = move(map.types);
            map.types = move(empty);
        }
        return move(projected);
    }
}
