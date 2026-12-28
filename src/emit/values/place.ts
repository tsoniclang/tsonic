import type { TypeId } from "@types/rows/type-rows";
import { fieldMember } from "../../tree/expression.js";
import type { Shapes } from "../../layout/size.js";
import type { Type } from "../../tree/type.js";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import { loan, carried } from "../../layout/loan.js";
import { armType, sequenceType } from "../../layout/shape.js";
import { armTag } from "../../layout/union.js";
import { ScalarConstant } from "@core/storage/constant";
import { SharedStep, PayloadStep, EntryStep, ElementStep, ArmStep, FieldStep, TargetStep, type PlaceId } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { identity, fieldAt } from "../../layout/class.js";
import { Member, Reference } from "../../tree/expression.js";

export function placeValue(shapes: Shapes, rows: Body, id: PlaceId): Reference | null {
    const program: borrow<Program> = shapes.program;
    const place = rows.place(id);
    const root = place.root;
    let value = new Reference(is<Id<Slot>>(root) ? root.position : program.constant(root).value.position);
    value.constant = !is<Id<Slot>>(root);
    let type = is<Id<Slot>>(root) ? rows.slot(root).type : program.constant(root).type;
    let lent = is<Id<Slot>>(root) && loan(program, type, rows.slot(root).content.read());
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = rows.step(rows.at(place.steps, i));
        if (is<TargetStep>(step)) {
            if (value.address) {
                value.fields.add(new Member("Value", null));
                value.address = false;
            }
            type = step.type;
            continue;
        }
        if (is<ArmStep>(step)) {
            const armIndex = armTag(program, step.type);
            if (armIndex === 0) {
                // No payload exists for absence. A loan still needs a
                // stable byte, including for a default UnionLoan.
                value.fields.add(new Member(lent ? "absence" : "emptyArm", null));
            } else if (lent) value.fields.add(projection(armType(shapes, step.type)));
            else {
                value.fields.add(new Member("Data", null));
                value.fields.add(new Member("a", armIndex));
            }
            lent = false;
            type = step.type;
            continue;
        }
        if (is<PayloadStep>(step)) { value.fields.add(new Member("Data", null)); type = step.type; continue; }
        if (is<EntryStep>(step) || is<ElementStep>(step)) {
            const member = indexed(shapes, type, step);
            if (member === null) return null;
            value.fields.add(member);
            type = step.type;
            continue;
        }
        if (is<SharedStep>(step)) {
            if (!common(shapes, rows, step, lent, value)) return null;
            lent = false;
            type = step.type;
            continue;
        }
        if (!is<FieldStep>(step)) return null;
        if (identity(program, type)) value.fields.add(new Member("object", type.position));
        value.fields.add(fieldMember(type.position, step.position));
        const content = fieldAt(program, type, step.position).content;
        lent = loan(program, step.type, content.read());
        value.borrowed = carried(program, step.type, content.read()) && !content.owned();
        value.address = !lent && !content.owned() && !value.borrowed;
        type = step.type;
    }
    value.descriptor = lent;
    return move(value);
}

function entry(step: EntryStep): Member {
    let access = new Member(step.key ? "KeyAt" : "ValueAt", null);
    access.index = step.entry.position;
    return access;
}

export function projection(type: Type): Member {
    let member = new Member("payload", null);
    member.armType = type;
    return member;
}

function element(program: Program, step: ElementStep): Member | null {
    const index = step.index;
    let member = new Member(is<Id<Slot>>(index) ? "variable" : "literal", null);
    if (is<Id<Slot>>(index)) member.index = index.position;
    else {
        const constant = program.value(index);
        if (!is<ScalarConstant>(constant)) return null;
        member.index = constant.value.bits.word3;
    }
    return member;
}

function common(shapes: Shapes, rows: Body, step: SharedStep, lent: boolean, value: mut<Reference>): boolean {
    const program: borrow<Program> = shapes.program;
    if (step.fields.count === 0) return false;
    for (let i: uint32 = 0; i < step.fields.count; i += 1) {
        const row = rows.member(rows.at(step.fields, i));
        const index = row.position;
        if (index === null) return false;
        if (!fieldAt(program, row.member, index).content.owned()) return false;
        let member = new Member("common", armTag(program, row.member));
        if (identity(program, row.member)) member.payload = row.member.position;
        member.index = index;
        member.product = row.member.position;
        if (lent) member.armType = armType(shapes, row.member);
        value.fields.add(member);
    }
    value.fields.add(new Member("selected", null));
    return true;
}

function indexed(shapes: Shapes, type: TypeId, step: EntryStep | ElementStep): Member | null {
    if (is<EntryStep>(step)) return entry(step);
    let member = element(shapes.program, step);
    if (member === null) return null;
    const sequence = sequenceType(shapes, type);
    if (sequence !== null) member.inline = !sequence.inlineStorage.isEmpty;
    return member;
}
