import { createList } from "../../../src/platform/list.js";
import { Specialization } from "../../../src/instances/occurrences.js";
import type { ExternalId } from "../../../src/core/storage/key.js";
import type { Origin } from "../../../src/core/storage/origin.js";
import type { Finding } from "../../../src/diagnostics/finding.js";
import { ModuleKey } from "../../../src/source/project.js";
import { Span } from "../../../src/source/span.js";
import { checks, Dimensions, divide, Locations, type Sites } from "../../../src/instances/checks.js";
import { BodyStamps } from "../../../src/core/bodies/structure.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import type { Arena } from "../../../src/base/identity/arena.js";
import { type Body, BodyRows, type Branch as TemplateBranch } from "../../../src/core/bodies/body.js";
import { type Bound, Test } from "../../../src/core/operations/compute.js";
import type { Constant } from "../../../src/core/storage/constant.js";
import { Leave } from "../../../src/core/operations/control.js";
import { Application, Instance, ordinaryForm } from "../../../src/core/bodies/function.js";
import type { ProgramRows } from "../../../src/program/rows/program.js";
import { CallSignature, Input } from "../../../src/core/storage/signature.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import { Run, type ProgramPool } from "../../../src/core/storage/run.js";
import { Ways } from "../../../src/core/bodies/ways.js";
import type { Reports } from "../../../src/diagnostics/reports.js";
import { Code } from "../../../src/instances/part.js";
import { active } from "../../../src/instances/active.js";
import { Division, type Question, surelyFalse, surelyTrue, undecided } from "../../../src/instances/question.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { Relocation } from "../../../src/instances/relocate.js";
import { SharedFields, type Shapes } from "../../../src/instances/shared-fields.js";
import { substitute } from "../../../src/instances/substitute.js";
import { tidy } from "../../../src/instances/tidy.js";
import { Uses } from "../../../src/instances/retention/uses.js";
import type { Declaration } from "../../../src/names/declarations/declaration.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../../src/platform/core.js";
import { kindNever, kindUnion } from "../../../src/types/domains/domains.js";
import type { Types } from "../../../src/types/formation/formation.js";
import type { TypeId, TypeRow } from "../../../src/types/rows/type-rows.js";
import type { Scalar } from "../../../src/types/domains/value.js";
import type { Draft } from "./bodies.tsonic.js";
import { type Builder, definition, typeAt } from "./builder.tsonic.js";
import { checked, createReports } from "./checked.tsonic.js";
import { written } from "./functions.tsonic.js";

export class BoundSites implements Sites {
    readonly site: Span;
    constructor() {
        this.site = new Span(new ModuleKey("app", "bounds", 0), 0, 1);
    }

    operation(at: Origin): Span {
        throw new Error("Unexpected arithmetic operation");
    }
    index(row: Bound, at: Origin): Locations {
        return new Locations(this.site, this.site);
    }
    shift(at: Origin): Locations {
        throw new Error("Unexpected shift");
    }
    part(at: Origin, input: uint32): Locations {
        throw new Error("Unexpected slice");
    }
    typeArgument(at: Origin, input: uint32): Locations {
        throw new Error("Unexpected type argument");
    }
    array(at: Origin): Span {
        throw new Error("Unexpected array");
    }
    lacking(at: Origin): Finding {
        throw new Error("Unexpected built-in");
    }
    refused(target: ExternalId, at: Origin, reports: mut<Reports>): boolean {
        throw new Error("Unexpected refusal");
    }
    excludes(target: ExternalId, input: uint32): boolean {
        throw new Error("Unexpected exclusion");
    }
    input(at: Origin, target: ExternalId, position: uint32): Locations {
        throw new Error("Unexpected argument");
    }
}

// Instances of a template that a test writes.
export function openType(builder: mut<Builder>): uint32 {
    const declaration = new Id<Declaration>(builder.declarations);
    builder.declarations += 1;
    return builder.types.parameter(declaration, 0).position;
}

// The closed type of each open one.
export class Projection {
    from: IdList<TypeRow>;
    to: IdList<TypeRow>;

    constructor() {
        this.from = new IdList<TypeRow>();
        this.to = new IdList<TypeRow>();
    }
}

export function createProjection(): Projection {
    return new Projection();
}
export function projects(projection: mut<Projection>, from: uint32, to: uint32): void {
    projection.from.append(typeAt(from));
    projection.to.append(typeAt(to));
}

// The fields of the classes of the test program. A shape is a class too.
class Records implements Shapes {
    private readonly rows: borrow<ProgramRows, rows>;

    constructor(rows: ProgramRows) {
        this.rows = rows;
    }

    field(type: TypeId, name: string, content: TypeId): uint32 | null {
        const layout = this.rows.classLayout(type);
        if (layout === null) {
            return null;
        }
        for (let position: uint32 = 0; position < layout.fields.count; position += 1) {
            const field = this.rows.fields.at(this.rows.pool.at(layout.fields, position));
            if (field.name === name && field.type.same(content)) {
                return position;
            }
        }
        return null;
    }

    nameAt(type: TypeId, position: uint32): string {
        const layout = this.rows.classLayout(type);
        if (layout === null) {
            throw new Error("The type has no fields");
        }
        return this.rows.fields.at(this.rows.pool.at(layout.fields, position)).name;
    }

    fits(type: TypeId, shape: TypeId): boolean {
        const layout = this.rows.classLayout(shape);
        if (layout === null) {
            throw new Error("The shape has no fields");
        }
        for (let position: uint32 = 0; position < layout.fields.count; position += 1) {
            const field = this.rows.fields.at(this.rows.pool.at(layout.fields, position));
            if (this.field(type, field.name, field.type) === null) {
                return false;
            }
        }
        return true;
    }
}

// Answers the tests of a shape. Only the fields of the closed types say what an instance contains.
class Asked implements Question {
    private readonly map: borrow<Relocation, map>;
    private types: mut<Types, types>;
    private readonly records: borrow<Records, records>;

    constructor(map: Relocation, types: mut<Types>, records: Records) {
        this.map = map;
        this.types = types;
        this.records = records;
    }

    closed(): boolean {
        return true;
    }

    private member(type: TypeId, position: uint32): TypeId {
        return this.types.kind(type).same(kindUnion) ? this.types.alternative(type, position) : type;
    }

    test(
        this: mut<Asked>,
        rows: BodyRows,
        id: Id<OperationRow>,
        _left: TypeId | null,
        reports: mut<Reports>,
    ): Division | null {
        const row = rows.operations.at(id).operation;
        if (!is<Test>(row)) {
            throw new Error("Expected a test");
        }
        const asked = row.predicate;
        if (asked === null) {
            return new Division(undecided, null, null);
        }
        const type = this.map.type(rows.places.at(row.place).type);
        const count: uint32 = this.types.kind(type).same(kindUnion) ? this.types.alternativeCount(type) : 1;
        let arms = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < count; i += 1) {
            const arm = this.member(type, i);
            if (this.records.fits(arm, this.map.type(asked))) {
                arms.append(arm);
            }
        }
        if (arms.count() === 0) {
            return new Division(surelyFalse, this.types.primitive(kindNever), null);
        }
        if (arms.count() === count) {
            return new Division(surelyTrue, type, null);
        }
        const split = divide(this.types, type, arms, reports, new BoundSites().site);
        return split === null ? null : new Division(undecided, split.matched, split.remaining);
    }

    term(this: mut<Asked>, _term: TypeId, _reports: mut<Reports>): Scalar | string | null {
        return null;
    }
    field(type: TypeId, position: uint32): string {
        return this.records.nameAt(type, position);
    }
    single(this: mut<Asked>, type: TypeId, _reports: mut<Reports>): boolean {
        return !this.types.kind(this.map.type(type)).same(kindUnion);
    }

    close(this: mut<Asked>, type: TypeId, _reports: mut<Reports>): TypeId | null {
        return this.map.type(type);
    }
    union(this: mut<Asked>, _left: TypeId, _right: TypeId, _reports: mut<Reports>): TypeId | null {
        return null;
    }
    common(this: mut<Asked>, _path: TypeId, end: TypeId, _reports: mut<Reports>): TypeId {
        return end;
    }
    admit(_work: uint32, _reports: mut<Reports>): boolean {
        return true;
    }
}

// What the instance contains of the template.
function contained(stamps: mut<BodyStamps>, question: mut<Asked>, template: Body, constants: Arena<Constant>): Code {
    let ways = new Ways();
    for (let i: uint32 = 0; i < template.rows.operations.count(); i += 1) {
        ways.add(false, !is<Leave>(template.rows.operations.at(new Id<OperationRow>(i)).operation), 0);
    }
    let reports = createReports();
    const kept = active(question, template, ways, constants, reports, null);
    if (kept === null) {
        throw new Error("The limit is reached");
    }
    const uses = new Uses(template, kept);
    let selected = new Ways();
    kept.project(ways, selected);
    return new Code(tidy(template, kept, uses, stamps, null), move(selected), createList<TemplateBranch>(), null);
}

function relocation(builder: Builder, projection: Projection): Relocation {
    let map = new Relocation();
    for (let constant: uint32 = 0; constant < builder.rows.constants.count(); constant += 1) {
        map.constants.insert(constant, 0, constant);
    }
    for (let position: uint32 = 0; position < projection.from.count(); position += 1) {
        map.types.insert(projection.from.at(position).position, 0, projection.to.at(position).position);
    }
    for (let type: uint32 = 0; type < builder.types.count(); type += 1) {
        map.types.insert(type, 0, type);
    }
    for (let instance: uint32 = 0; instance < builder.rows.instances.count(); instance += 1) {
        map.targets.insert(instance, 0, instance);
    }
    return move(map);
}

export function applied(
    builder: mut<Builder>,
    draft: owned<Draft>,
    projection: Projection,
    name: string,
    result: uint32,
): uint32 {
    const empty = new BodyRows(draft.code.owner);
    const rows = move(draft.code);
    draft.code = move(empty);
    const template = written(move(rows), draft, result);
    let map = relocation(builder, projection);
    const records = new Records(builder.rows);
    let question = new Asked(map, builder.types, records);
    const left = contained(builder.stamps, question, template, builder.rows.constants);
    // A retained predicate can introduce a union of matching members.
    for (let i = map.types.count(); i < builder.types.count(); i += 1) {
        map.types.insert(i, 0, i);
    }
    const sites = new BoundSites();
    const dimensions = new Dimensions(builder.rows.constants, sites, sites.site);
    let reports = createReports();
    if (!checks(builder.types, left.body.rows, map, dimensions, reports)) {
        throw new Error("Rejected closed operation in an evaluation fixture");
    }
    let selected = new Ways();
    const body = substitute(
        new Specialization(new SharedFields(builder.types, records), map),
        left,
        null,
        selected,
        builder.stamps,
    );
    if (selected.count() !== body.operationCount()) {
        throw new Error("Mismatched selected ways");
    }
    let inputs = new IdList<Input>();
    for (let position: uint32 = 0; position < body.inputs.count; position += 1) {
        const slot: Slot = body.rows.slots.at(body.rows.pool.at(body.inputs, position));
        inputs.append(builder.rows.inputs.add(new Input(slot.type, slot.content)));
    }
    const given = body.result;
    if (given === null) {
        throw new Error("An instance of a test has a result");
    }
    const run = builder.rows.pool.run(inputs);
    const signature = new CallSignature(run, false, given.type, given.content, builder.types.ownedBinding());
    const position = builder.rows.instances.count();
    const code = checked(move(body), builder.rows, null);
    const application = new Application(null, new Run<TypeRow, ProgramPool>(0, 0));
    const named = definition(builder, name);
    builder.rows.instances.append(new Instance(named, application, ordinaryForm, signature, move(code)));
    return position;
}
