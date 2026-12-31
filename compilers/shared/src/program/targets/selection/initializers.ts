import { Id } from "../../../base/identity/id.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Fillers } from "../../../core/bodies/fillers.js";
import type { Child } from "../../../core/bodies/links.js";
import { Declare } from "../../../core/bodies/statements.js";
import { StatementRef } from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Copy, Write } from "../../../core/operations/transfer.js";
import { roleImplicitCopy } from "../../../core/storage/origin.js";
import { FieldStep, TargetStep, type PlaceId } from "../../../core/storage/place.js";
import {
    constantSlot,
    SlotUse,
    InputSlot,
    Slot,
    type SlotId,
    isLocal,
    isTemporary,
} from "../../../core/storage/slot.js";
import { type borrow, is, move, type uint32 } from "../../../platform/core.js";
import { rowAt } from "../../../platform/list.js";
import { kindString, kindRecord, kindUnion, kindNominal } from "../../../types/domains/domains.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "./facts.js";
import { ChoiceSources } from "./sources.js";

function initialPlace(program: Program, code: Verified, slot: SlotId, maker: OperationId): PlaceId | null {
    const local = code.body.slot(slot);
    const row = code.body.row(maker);
    const copy = row.operation;
    if (!is<Copy>(copy) || !row.origin.role.same(roleImplicitCopy)) {
        return null;
    }
    const place = code.body.place(copy.place);
    const root = place.root;

    if (!is<Id<Slot>>(root) || !place.type.same(local.type)) {
        return null;
    }
    const owner = code.body.slot(root);
    if (
        (!is<InputSlot>(owner.role) && (!isLocal(owner) || owner.name === null || !owner.content.owned())) ||
        program.rows.shared(owner.type)
    ) {
        return null;
    }
    const borrowed = !owner.content.owned();
    if (borrowed && place.steps.count === 0) {
        return null;
    }
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = code.body.step(code.body.at(place.steps, i));
        if (borrowed && i === 0) {
            if (!is<TargetStep>(step)) {
                return null;
            }
        } else if (!is<FieldStep>(step) || program.rows.shared(step.type)) {
            return null;
        }
    }
    return copy.place;
}

export class Initializers {
    private readonly code: borrow<Verified, code>;
    private readonly points: borrow<PointUses, points>;
    private readonly makers: borrow<Fillers, makers>;

    constructor(code: Verified, points: PointUses, makers: Fillers) {
        this.code = code;
        this.points = points;
        this.makers = makers;
    }

    sources(program: Program, selected: Facts, slot: SlotId): Uint32Vector | null {
        const code: borrow<Verified> = this.code;
        const makers: borrow<Fillers> = this.makers;
        const local = code.body.slot(slot);
        const role = local.role;
        if (!is<SlotUse>(role) || !role.same(constantSlot) || !local.content.owned()) {
            return null;
        }
        const kind = program.types.kind(local.type);
        if (
            !kind.same(kindString) &&
            (!(kind.same(kindRecord) || kind.same(kindUnion) || kind.same(kindNominal)) ||
                !selected.contents.valueOnly(local.type) ||
                selected.hasDuty(local.type))
        ) {
            return null;
        }
        const write = makers.only(slot);
        if (!is<Write>(write) || write.view !== null) {
            return null;
        }
        const temporary = write.value;
        if (!is<Id<Slot>>(temporary) || !isTemporary(code.body.slot(temporary))) {
            return null;
        }
        const maker = makers.source(temporary);
        const allOperations = code.body.operationCount();
        let result = new Uint32Vector(allOperations);
        if (maker !== null) {
            const source = initialPlace(program, code, slot, maker);
            if (!code.reached(maker) || source === null) {
                return null;
            }
            result.append(source.position);
            return move(result);
        }
        const origin = makers.source(slot);
        if (origin === null || !code.reached(origin)) {
            return null;
        }
        const tree = code.body.structure();
        const node = tree.link(origin).point.node;
        if (!is<StatementRef>(node)) {
            return null;
        }
        const statement = rowAt(tree.statements, node.position);
        if (!is<Declare<Child>>(statement.kind) || statement.kind.initial === null) {
            return null;
        }
        const arms = new ChoiceSources(code, this.points, statement.kind.initial.expression, temporary);
        if (arms.copies.count() === 0) {
            return null;
        }
        for (let i: uint32 = 0; i < arms.copies.count(); i += 1) {
            const source = initialPlace(program, code, slot, new Id<OperationRow>(arms.copies.at(i)));
            if (source === null) {
                return null;
            }
            result.append(source.position);
        }
        return move(result);
    }
}
