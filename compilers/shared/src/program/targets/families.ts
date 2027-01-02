import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { Origin } from "../../core/storage/origin.js";
import type { Demand } from "../rows/demand.js";
import type { BodyList } from "../rows/body-list.js";
import { is, move, type ImplicitlyCopyable, type borrow, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { kindNominal } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";
import { argumentsOf, declared, variables } from "../rows/patterns.js";
import { Images } from "../types/patterns.js";

export function families(program: Program, selected: Selection): Uint32Vector {
    let images = new Images(program.types);
    const demands: borrow<List<Demand>> = selected.facts.demand;
    for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
        const subject = rowAt(demands, i).subject;
        if (!is<Id<TypeRow>>(subject)) {
            continue;
        }
        const alias = declared(program.types, subject);
        if (alias !== null) {
            images.add(alias.template, subject);
            images.add(subject, subject);
        }
        if (!program.types.kind(subject).same(kindNominal) || program.types.argumentCount(subject) === 0) {
            continue;
        }
        const layout = program.classLayout(subject);
        if (layout !== null) {
            for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
                const field = program.field(program.at(layout.fields, j));
                images.add(field.declared, field.type);
            }
        }
    }
    const bodies: borrow<BodyList> = selected.facts.bodies;
    for (let i: uint32 = 0; i < bodies.count; i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const body: borrow<Body> = bodies.code(program, i).body;
        images.body(body);
    }
    return images.origins(program.rows.recordPatterns);
}

export class ShapeParameter implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly name: string | null;

    constructor(type: TypeId, name: owned<string | null>) {
        this.type = type;
        this.name = name;
    }
}

// An open union or record of the source, with the parameters of its alias or the variables in it.
export class SharedShape {
    readonly source: TypeId;
    readonly name: string | null;
    // Where the alias that gives the name is declared.
    readonly origin: Origin | null;
    readonly parameters: List<ShapeParameter>;
    private readonly types: borrow<Types, program>;
    readonly pattern: TypeId;

    constructor(program: Program, source: TypeId) {
        this.types = program.types;
        this.source = source;
        let parameters = createList<ShapeParameter>();
        const usage = declared(program.types, source);
        if (usage !== null) {
            this.name = program.name(usage.declaration);
            this.origin = program.rows.declarationOrigin(usage.declaration);
            this.pattern = usage.template;
            for (let i: uint32 = 0; i < usage.actuals.count; i += 1) {
                const type = program.types.parameterAt(usage.declaration, i);
                if (type !== null) {
                    appendRow(parameters, new ShapeParameter(type, program.parameterName(type)));
                }
            }
        } else {
            this.name = null;
            this.origin = null;
            this.pattern = source;
            const used = variables(program.types, source);
            for (let i: uint32 = 0; i < used.count(); i += 1) {
                const type = used.at(i);
                appendRow(parameters, new ShapeParameter(type, program.parameterName(type)));
            }
        }
        this.parameters = move(parameters);
    }

    argument(image: TypeId, position: uint32): TypeId | null {
        if (position >= rowCount(this.parameters)) {
            return null;
        }
        let matches = new PairIndex();
        if (!argumentsOf(this.types, this.pattern, image, matches)) {
            return null;
        }
        const actual = matches.lookup(rowAt(this.parameters, position).type.position, 0);
        return actual === null ? null : new Id<TypeRow>(actual);
    }
}
