import type { ConstantId } from "../core/storage/constant.js";
import type { Structure } from "../core/bodies/links.js";
import type { Specialization } from "./occurrences.js";
import type { borrow } from "../platform/core.js";
import { Id } from "../base/identity/id.js";
import { zeros } from "../base/identity/uint32-vector.js";
import type { BodyRows } from "../core/bodies/body.js";
import { Local, ScopeRow } from "../core/bodies/links.js";
import { BindingRef, ScopeRef } from "../core/bodies/structure.js";
import type { Slot } from "../core/storage/slot.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { expressions } from "./expressions.js";
import type { Occurrences } from "./occurrences.js";
import { Renumbering } from "./renumber.js";
import { statements } from "./statements.js";

export function sealStructure(ids: Occurrences, rows: mut<BodyRows>, fallback: ConstantId | null): void {
    const root = ids.statement(ids.source.root);
    let values = expressions(ids, rows);
    const blocks = statements(ids, rows, values, fallback);
    const bindings = locals(ids, rows);
    const marks = scopes(ids);
    rows.seal(root, move(blocks), move(values), move(bindings), move(marks));
}

function locals(ids: Occurrences, rows: BodyRows): List<Local> {
    const change: borrow<Specialization | Renumbering> = ids.change;
    const before: borrow<Structure> = ids.source;
    let result = createList<Local>();
    let seen = zeros(rows.slots.count());
    for (let i: uint32 = 0; i < rowCount(before.bindings); i += 1) {
        const old: Local = rowAt(before.bindings, i);
        if (is<Renumbering>(change) && !change.retained().binding(old.binding)) {
            continue;
        }
        const local = ids.binding(old.binding);
        const slot = is<Renumbering>(change) ? change.slot(old.slot) : old.slot;
        if (local.position !== rowCount(result) || seen.at(slot.position) !== 0) {
            throw new Error("Invalid destination binding or duplicate slot");
        }
        seen.replace(slot.position, 1);
        const declaration = old.declaration === null ? null : ids.statement(old.declaration);
        appendRow(result, new Local(local, declaration, old.name, ids.scope(old.scope), slot));
    }
    if (rowCount(result) < rows.slots.count()) {
        let parents = zeros(rows.scopes.count());
        for (let i: uint32 = 0; i < rowCount(before.scopes); i += 1) {
            const row: ScopeRow = rowAt(before.scopes, i);
            if (is<Renumbering>(change) && change.retained().scope(row.scope)) {
                parents.replace(change.scope(row.proof).position, ids.scope(row.scope).position + 1);
            }
        }
        for (let i = rowCount(result); i < rows.slots.count(); i += 1) {
            const slot = new Id<Slot>(i);
            const parent = parents.at(rows.slots.at(slot).scope.position);
            if (parent === 0 || seen.at(i) !== 0 || !is<Renumbering>(change) || !change.kept.expanded) {
                throw new Error("Missing source of a generated binding");
            }
            appendRow(
                result,
                new Local(new BindingRef(rows.owner, i), null, null, new ScopeRef(rows.owner, parent - 1), slot),
            );
        }
    }
    return move(result);
}

function scopes(ids: Occurrences): List<ScopeRow> {
    const change: borrow<Specialization | Renumbering> = ids.change;
    const before: borrow<Structure> = ids.source;
    let result = createList<ScopeRow>();
    let seen = zeros(rowCount(before.scopes));
    for (let i: uint32 = 0; i < rowCount(before.scopes); i += 1) {
        const old: ScopeRow = rowAt(before.scopes, i);
        if (is<Renumbering>(change) && !change.retained().scope(old.scope)) {
            continue;
        }
        const scope = ids.scope(old.scope);
        const parent = old.parent === null ? null : ids.scope(old.parent);
        const proof = is<Renumbering>(change) ? change.scope(old.proof) : old.proof;
        if (parent === null ? scope.position !== 0 : parent.position >= scope.position) {
            throw new Error("Invalid lexical scope parent");
        }
        if (scope.position !== rowCount(result) || seen.at(proof.position) !== 0) {
            throw new Error("Invalid destination scope or duplicate proof scope");
        }
        seen.replace(proof.position, 1);
        appendRow(result, new ScopeRow(scope, parent, proof));
    }
    return move(result);
}
