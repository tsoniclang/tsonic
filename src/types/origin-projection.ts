import { chargeSubstitution } from "../model/charges.js";
import { DeclarationList } from "../model/id-lists.js";
import type { DeclarationId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { kindAbsence, kindBoolean, kindFin, kindFixedArray, kindNever, kindNominal, kindString,
    kindUnion, kindVoid } from "../model/type-kinds.js";
import { move, type mut, type uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Types } from "./formation.js";
import { ResultBinding, type ResultBindingId } from "./origins.js";
import { TypeList } from "./type-rows.js";

// The signature walk supplies field paths in declaration space. For a
// generic leaf, remember which actual argument replaces that subtree.
export class OriginLayouts {
    private emptyClasses: PairIndex;
    private permanent: PairIndex;
    private parameters: PairIndex;
    private prefixes: PairIndex;
    private targets: PairIndex;

    constructor() {
        this.emptyClasses = new PairIndex();
        this.permanent = new PairIndex();
        this.parameters = new PairIndex();
        this.prefixes = new PairIndex();
        this.targets = new PairIndex();
    }

    empty(owner: DeclarationId): boolean { return this.emptyClasses.lookup(owner.index(), 0) !== null; }

    markEmpty(this: mut<OriginLayouts>, owner: DeclarationId): void {
        this.emptyClasses.insert(owner.index(), 0, 0);
    }

    record(this: mut<OriginLayouts>, owner: DeclarationId, fields: DeclarationList, slot: uint32 | null): void {
        if (slot === null) {
            this.permanent.insert(owner.index(), 0, 0);
            return;
        }
        this.parameters.insert(owner.index(), slot, 0);
        let prefix: uint32 = 0;
        for (let depth: uint32 = 0; depth < fields.count(); depth += 1) {
            const next = this.prefixes.count() + 1;
            prefix = this.prefixes.insert(prefix, fields.at(depth).index(), next) ?? next;
        }
        this.targets.insert(owner.index(), prefix, slot);
    }

    // A missing projection is not evidence of an empty path.
    project(types: Types, root: TypeId, binding: ResultBinding, row: uint32): TypeId | null {
        let type = root;
        let prefix: uint32 = 0;
        for (let depth: uint32 = 0; depth < binding.at(row).fieldCount(); depth += 1) {
            if (!types.kind(type).same(kindNominal)) return null;
            const next = this.prefixes.lookup(prefix, binding.field(row, depth).index());
            if (next === null) return null;
            prefix = next;
            const slot = this.targets.lookup(types.nominalOwner(type).index(), prefix);
            if (slot === null) continue;
            if (slot >= types.argumentCount(type)) return null;
            type = types.argument(type, slot);
            prefix = 0;
        }
        return prefix === 0 ? type : null;
    }

    vacant(types: Types, root: TypeId, reports: mut<Reports>, site: Span): boolean {
        let pending = new TypeList();
        pending.append(root);
        let visited = new PairIndex();
        while (pending.count() !== 0) {
            const type = pending.pop();
            if (visited.insert(type.index(), 0, 0) !== null) continue;
            const kind = types.kind(type);
            if (kind.numeric() || kind.same(kindAbsence) || kind.same(kindBoolean) || kind.same(kindString)
                || kind.same(kindVoid) || kind.same(kindNever) || kind.same(kindFin)) continue;
            if (kind.same(kindFixedArray)) {
                pending.append(types.argument(type, 0));
            } else if (kind.same(kindUnion)) {
                const count = types.alternativeCount(type);
                if (!reports.admitWork(chargeSubstitution, count, site)) return false;
                for (let index: uint32 = 0; index < count; index += 1) pending.append(types.alternative(type, index));
            } else if (kind.same(kindNominal)) {
                const owner = types.nominalOwner(type);
                if (this.empty(owner)) continue;
                if (this.permanent.lookup(owner.index(), 0) !== null) return false;
                const count = types.argumentCount(type);
                if (!reports.admitWork(chargeSubstitution, count, site)) return false;
                let stored = false;
                for (let index: uint32 = 0; index < count; index += 1) {
                    if (this.parameters.lookup(owner.index(), index) === null) continue;
                    stored = true;
                    pending.append(types.argument(type, index));
                }
                if (!stored) return false;
            } else return false;
        }
        return true;
    }
}

export function projectedBinding(types: mut<Types>, signature: TypeId, result: TypeId,
    reports: mut<Reports>, site: Span): ResultBindingId | null {
    const id = types.resultBindingId(signature);
    if (id.index() === 0 || types.resultType(signature).index() === result.index()) return id;
    const binding = types.binding(id);
    if (!binding.access.value()) return id;
    let retained = new ResultBinding(binding.access);
    let previous: uint32 | null = null;
    let first: uint32 = 0;
    let path = new DeclarationList();
    for (let row: uint32 = 0; row < binding.count(); row += 1) {
        const origin = binding.at(row);
        if (!reports.admitWork(chargeSubstitution, origin.fieldCount() + 1, site)) return null;
        if (origin.access.value() && origin.shape.subtree()) {
            const actual = types.layouts.project(types, result, binding, row);
            if (actual !== null && types.layouts.vacant(types, actual, reports, site)) continue;
            if (reports.stopped()) return null;
        }
        if (previous !== origin.offset) {
            first = retained.count();
            previous = origin.offset;
            path.truncate(0);
            for (let step: uint32 = 0; step < origin.fieldCount(); step += 1) path.append(binding.field(row, step));
        }
        retained.append(first, path, origin.parameter, origin.access, origin.carried, origin.shape, origin.inputDepth);
    }
    if (retained.count() === binding.count()) return id;
    return types.internBinding(move(retained));
}
