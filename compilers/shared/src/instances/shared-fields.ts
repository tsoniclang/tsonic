import type { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import { PairIndex } from "../base/identity/pair-index.js";
import type { BodyRows } from "../core/bodies/body.js";
import { FieldStep, MemberField, SharedStep } from "../core/storage/place.js";
import { type borrow, Error, move, type mut, type uint32 } from "../platform/core.js";
import { kindUnion } from "../types/domains/domains.js";
import type { Types } from "../types/formation/formation.js";
import type { TypeId, TypeRow } from "../types/rows/type-rows.js";

// What a closed type offers by name.
export interface Shapes {
    // The position of the public field with this name that holds a value of this type. Null if the type has none.
    field(type: TypeId, name: string, content: TypeId): uint32 | null;
    // Whether the type has all fields of the record type.
    fits(type: TypeId, shape: TypeId): boolean;
}

// Finds the fields of an instance that its template knows only by name. Nothing is chosen again: the template was checked.
export class SharedFields {
    readonly types: borrow<Types, types>;
    private readonly shapes: borrow<Shapes, shapes>;

    constructor(types: Types, shapes: Shapes) {
        this.types = types;
        this.shapes = shapes;
    }

    private count(type: TypeId): uint32 {
        return this.types.kind(type).same(kindUnion) ? this.types.alternativeCount(type) : 1;
    }
    private member(type: TypeId, position: uint32): TypeId {
        return this.types.kind(type).same(kindUnion) ? this.types.alternative(type, position) : type;
    }

    // The step below a place of the type `parent`, or below a module constant if that is null. The types in `row` are closed
    // already. A test has made sure that a member has the field, or this place would not be in the instance.
    step(row: SharedStep, parent: TypeId | null, rows: mut<BodyRows>): FieldStep | SharedStep {
        const single = parent !== null && !this.types.kind(parent).same(kindUnion);
        let found = new IdList<MemberField>();
        let seen = new PairIndex();
        for (let position: uint32 = 0; position < row.fields.count; position += 1) {
            const known: MemberField = rows.members.at(rows.pool.at(row.fields, position));
            const count = this.count(known.member);
            for (let next: uint32 = 0; next < count; next += 1) {
                const member = this.member(known.member, next);
                const place = known.position ?? this.shapes.field(member, row.name, row.type);
                if (place === null || seen.insert(member.position, 0, 0) !== null) {
                    continue;
                }
                if (single) {
                    return new FieldStep(place, row.type);
                }
                found.append(rows.members.add(new MemberField(member, place)));
            }
        }
        if (found.count() === 0) {
            throw new Error("No member has a common field");
        }
        return new SharedStep(row.name, row.type, rows.pool.run(found));
    }

    // The members of the type that have the shape.
    arms(type: TypeId, shape: TypeId): IdList<TypeRow> {
        let result = new IdList<TypeRow>();
        const count = this.count(type);
        for (let position: uint32 = 0; position < count; position += 1) {
            const member: Id<TypeRow> = this.member(type, position);
            if (this.shapes.fits(member, shape)) {
                result.append(member);
            }
        }
        return move(result);
    }
}
