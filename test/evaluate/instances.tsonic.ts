import { Id } from "../../src/base/id.js";
import { IdList } from "../../src/base/id-list.js";
import { BodyRows } from "../../src/core/body.js";
import type { Constant } from "../../src/core/constant.js";
import { Application, Instance, ordinaryForm } from "../../src/core/function.js";
import type { ProgramRows } from "../../src/program/program.js";
import { CallSignature, Input } from "../../src/core/signature.js";
import { Run } from "../../src/core/run.js";
import type { Slot } from "../../src/core/slot.js";
import { Relocation } from "../../src/instances/relocate.js";
import { SharedFields, type Shapes } from "../../src/instances/shared-fields.js";
import { substitute } from "../../src/instances/substitute.js";
import { type Conversion, Range } from "../../src/instances/template.js";
import type { Declaration } from "../../src/names/declaration.js";
import { type borrow, Error, move, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import type { TypeId, TypeRow } from "../../src/types/type-rows.js";
import type { Draft } from "./bodies.tsonic.js";
import { type Builder, definition, typeAt } from "./builder.tsonic.js";
import { checked } from "./checked.tsonic.js";
import { written } from "./functions.tsonic.js";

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

export function createProjection(): Projection { return new Projection(); }
export function projects(projection: mut<Projection>, from: uint32, to: uint32): void {
    projection.from.append(typeAt(from));
    projection.to.append(typeAt(to));
}

// The fields of the classes of the test program. A shape is a class too.
class Records implements Shapes {
    private readonly rows: borrow<ProgramRows, rows>;

    constructor(rows: ProgramRows) { this.rows = rows; }

    field(type: TypeId, name: string, content: TypeId): uint32 | null {
        const layout = this.rows.classLayout(type);
        if (layout === null) return null;
        for (let position: uint32 = 0; position < layout.fields.count; position += 1) {
            const field = this.rows.fields.at(this.rows.pool.at(layout.fields, position));
            if (field.name === name && field.type.same(content)) return position;
        }
        return null;
    }

    fits(type: TypeId, shape: TypeId): boolean {
        const layout = this.rows.classLayout(shape);
        if (layout === null) throw new Error("The shape has no fields");
        for (let position: uint32 = 0; position < layout.fields.count; position += 1) {
            const field = this.rows.fields.at(this.rows.pool.at(layout.fields, position));
            if (this.field(type, field.name, field.type) === null) return false;
        }
        return true;
    }
}

function relocation(builder: Builder, projection: Projection): Relocation {
    const constants = new Run<Constant>(0, builder.rows.constants.count());
    let map = new Relocation(new Range(0, constants, new Run<Conversion>(0, 0)), 0, 0);
    for (let position: uint32 = 0; position < projection.from.count(); position += 1) {
        map.types.insert(projection.from.at(position).position, 0, projection.to.at(position).position);
    }
    for (let type: uint32 = 0; type < builder.types.count(); type += 1) map.types.insert(type, 0, type);
    for (let instance: uint32 = 0; instance < builder.rows.instances.count(); instance += 1) map.targets.insert(instance, 0, instance);
    return move(map);
}

export function applied(builder: mut<Builder>, draft: owned<Draft>, projection: Projection, name: string, result: uint32): uint32 {
    const empty = new BodyRows();
    const rows = move(draft.code);
    draft.code = move(empty);
    const template = written(move(rows), draft, result);
    const map = relocation(builder, projection);
    const records = new Records(builder.rows);
    const body = substitute(new SharedFields(builder.types, records), template, map);
    let inputs = new IdList<Input>();
    for (let position: uint32 = 0; position < body.inputs.count; position += 1) {
        const slot: Slot = body.rows.slots.at(body.rows.pool.at(body.inputs, position));
        inputs.append(builder.rows.inputs.add(new Input(slot.type, slot.content)));
    }
    const given = body.result;
    if (given === null) throw new Error("An instance of a test has a result");
    const run = builder.rows.pool.run(inputs);
    const signature = new CallSignature(run, false, given.type, given.content, builder.types.ownedBinding());
    const position = builder.rows.instances.count();
    const code = checked(move(body), builder.rows);
    const application = new Application(null, new Run<TypeRow>(0, 0));
    const named = definition(builder, name);
    builder.rows.instances.append(new Instance(named, application, ordinaryForm, signature, move(code)));
    return position;
}
