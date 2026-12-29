import { Field, Member, SharedField } from "../core/bodies/expressions.js";
import { appendRow, createList, rowAt, rowCount } from "../platform/list.js";
import type { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import { PairIndex } from "../base/identity/pair-index.js";
import type { BodyRows } from "../core/bodies/body.js";
import { FieldStep, MemberField, SharedStep } from "../core/storage/place.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../platform/core.js";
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

    field(row: SharedField, parent: TypeId | null): Field | SharedField {
        const single = parent !== null && !this.types.kind(parent).same(kindUnion);
        let found = createList<Member>();
        let seen = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(row.members); i += 1) {
            const known: Member = rowAt(row.members, i);
            for (let next: uint32 = 0; next < this.count(known.type); next += 1) {
                const member = this.member(known.type, next);
                const position = known.field ?? this.shapes.field(member, row.name, row.type);
                if (seen.insert(member.position, 0, 0) !== null) {
                    continue;
                }
                if (single && position !== null) {
                    return new Field(position);
                }
                appendRow(found, new Member(member, position));
            }
        }
        if (rowCount(found) === 0) {
            throw new Error("No alternative of a shared field");
        }
        return new SharedField(row.name, row.type, move(found));
    }

    step(row: SharedStep, parent: TypeId | null, rows: mut<BodyRows>): FieldStep | SharedStep {
        let members = createList<Member>();
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            const known = rows.members.at(rows.pool.at(row.fields, i));
            appendRow(members, new Member(known.member, known.position));
        }
        const selected = this.field(new SharedField(row.name, row.type, move(members)), parent);
        if (is<Field>(selected)) {
            return new FieldStep(selected.position, row.type);
        }
        let found = new IdList<MemberField>();
        for (let i: uint32 = 0; i < rowCount(selected.members); i += 1) {
            const member: Member = rowAt(selected.members, i);
            if (member.field !== null) {
                found.append(rows.members.add(new MemberField(member.type, member.field)));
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
