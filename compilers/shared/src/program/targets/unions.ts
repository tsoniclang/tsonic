import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { TemplateTypes, Body } from "../../core/bodies/body.js";
import type { Slot } from "../../core/storage/slot.js";
import type { Demand } from "../rows/demand.js";
import type { InstanceKey } from "../../core/storage/key.js";
import { is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount, type List } from "../../platform/list.js";
import { kindAbsence, kindUnion, kindList, kindNominal, kindVariable } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./control/select.js";

// A union is sorted anew at each substitution. Only a unique nominal
// declaration identifies a varying tagged arm. In T | null the other
// arm follows from the absence arm even when T has no nominal head.
export function arm(types: Types, union: TypeId, source: TypeId): TypeId | null {
    if (!types.kind(union).same(kindUnion)) {
        return null;
    }
    const kind = types.kind(source);
    const count = types.memberCount(union);
    let found: TypeId | null = null;
    let ambiguous = false;
    for (let i: uint32 = 0; i < count; i += 1) {
        const item = types.member(union, i);
        if (item.same(source)) {
            return item;
        }
        const other = types.kind(item);
        const same =
            kind.same(kindNominal) &&
            other.same(kindNominal) &&
            types.nominalOwner(source).same(types.nominalOwner(item));
        if (
            same ||
            (count === 2 &&
                !kind.same(kindAbsence) &&
                (kind.same(kindVariable) || other.same(kindVariable)) &&
                types.kind(types.member(union, 1 - i)).same(kindAbsence))
        ) {
            // A later member may still be the exact match.
            ambiguous = found !== null;
            found = item;
        }
    }
    return ambiguous ? null : found;
}

class Images {
    private readonly types: borrow<Types, types>;
    private pairs: PairIndex;
    private counts: Uint32Vector;

    constructor(types: Types) {
        this.types = types;
        this.pairs = new PairIndex();
        this.counts = zeros(types.count());
    }

    add(this: mut<Images>, source: TypeId | null, closed: TypeId): void {
        if (source === null || !this.types.open(source)) {
            return;
        }
        const kind = this.types.kind(source);
        if (!kind.same(this.types.kind(closed))) {
            return;
        }
        if (kind.same(kindUnion)) {
            this.include(source, closed);
            return;
        }
        if (
            (!kind.same(kindList) && !kind.same(kindNominal)) ||
            (kind.same(kindNominal) && !this.types.nominalOwner(source).same(this.types.nominalOwner(closed))) ||
            this.types.argumentCount(source) !== this.types.argumentCount(closed)
        ) {
            return;
        }
        for (let i: uint32 = 0; i < this.types.argumentCount(source); i += 1) {
            const left = this.types.argument(source, i);
            const right = this.types.argument(closed, i);
            this.add(left, right);
        }
    }

    private include(this: mut<Images>, source: TypeId, closed: TypeId): void {
        const count = this.types.memberCount(source);
        if (count !== this.types.memberCount(closed) || this.pairs.lookup(source.position, closed.position) !== null) {
            return;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const item = this.types.member(source, i);
            const chosen = arm(this.types, closed, item);
            const original = chosen === null ? null : arm(this.types, source, chosen);
            if (original === null || !original.same(item)) {
                return;
            }
        }
        this.pairs.insert(source.position, closed.position, 0);
        const prior = this.counts.at(source.position);
        this.counts.replace(source.position, prior + 1);
        for (let i: uint32 = 0; i < count; i += 1) {
            const item = this.types.member(source, i);
            const chosen = arm(this.types, closed, item);
            if (chosen !== null) {
                this.add(item, chosen);
            }
        }
        if (count > 2) {
            const left = this.types.withoutAbsence(source);
            const right = this.types.withoutAbsence(closed);
            if (!source.same(left) && !closed.same(right)) {
                this.add(left, right);
            }
        }
    }

    origins(): Uint32Vector {
        let result = zeros(this.types.count());
        for (let i: uint32 = 0; i < this.pairs.count(); i += 1) {
            const source = this.pairs.leftAt(i);
            const closed = this.pairs.rightAt(i);
            const prior = result.at(closed);
            const count = this.counts.at(source);
            if (
                prior === 0 ||
                count > this.counts.at(prior - 1) ||
                (count === this.counts.at(prior - 1) && source < prior - 1)
            ) {
                result.replace(closed, source + 1);
            }
        }
        return move(result);
    }
}

export function unions(program: Program, selected: Selection): Uint32Vector {
    let images = new Images(program.types);
    const demands: borrow<List<Demand>> = selected.facts.demand;
    for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
        const subject = rowAt(demands, i).subject;
        if (!is<Id<TypeRow>>(subject)) {
            continue;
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
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const instance = program.instance(new Id<InstanceKey>(i));
        const open: borrow<TemplateTypes | null> = instance.code.body.rows.template;
        if (open !== null) {
            const body: borrow<Body> = instance.code.body;
            const output = body.result;
            if (output !== null) {
                images.add(open.result, output.type);
            }
            for (let j: uint32 = 0; j < open.slots.count(); j += 1) {
                images.add(open.slots.at(j), body.slot(new Id<Slot>(j)).type);
            }
            const tree = body.structure();
            for (let j: uint32 = 0; j < open.expressions.count(); j += 1) {
                images.add(open.expressions.at(j), rowAt(tree.expressions, j).type);
            }
        }
    }
    return images.origins();
}
