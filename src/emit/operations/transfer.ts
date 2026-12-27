import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { OperationId } from "@core/operations/operation";
import type { Slot } from "@core/storage/slot";
import { Borrow, Copy, Move, Pin, type Transfer, Unpin, Write } from "@core/operations/transfer";
import { is, move, type mut, type owned, type uint32 } from "@platform/core";
import { Element, type Expression, Member, Reference } from "../../tree/expression.js";
import { Finalized, Protect, type Statement } from "../../tree/statement.js";
import { wholeSlot } from "@core/bodies/fillers";
import { keepPlace, lasting } from "./closure.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { copied } from "../adapters/helper.js";
import type { Homes } from "../slots/homes.js";
import { held, incoming, keyedField, passedKey, placeAddress, placeValue, storesAddress, Stored, stored } from "../values/place.js";
import { assign, give } from "../slots/result.js";
import type { Source } from "../frame/source.js";

// Whether an object that the operation takes is used twice.
export function reusesObject(source: Source, operation: Transfer): boolean {
    if (is<Pin>(operation) || is<Unpin>(operation)) return false;
    if (is<Move>(operation)) return keyedField(source, operation.place);
    if (is<Copy>(operation)) return keyedField(source, operation.place);
    return is<Borrow>(operation) ? keyedField(source, operation.place) : keyedField(source, operation.place);
}

// The new value, and the release of the previous one.
export class Replacement {
    readonly value: Stored;
    readonly statements: IdList<Statement>;
    readonly throws: boolean;

    constructor(value: Stored, statements: owned<IdList<Statement>>, throws: boolean) {
        this.value = value;
        this.statements = move(statements);
        this.throws = throws;
    }
}

function lend(frame: mut<Frame>, source: Source, operation: Borrow): Stored {
    if (!source.addressed(operation.result)) return new Stored(placeValue(frame, source, operation.place), null);
    const address = placeAddress(frame, source, operation.place);
    const key = passedKey(frame.link.tree, address);
    return new Stored(address.base, key);
}

// The new value under a name, because the release of the old one comes before the store.
export function writtenValue(frame: mut<Frame>, source: Source, operation: Write): Stored {
    const location = storesAddress(source, operation.place);
    const value = incoming(frame, source, operation.value, location);
    const kept = frame.keep(value.value, null);
    const key = value.key;
    if (key === null) return new Stored(kept, null);
    return new Stored(kept, frame.keep(key, null));
}

// Releases the old value and stores the new one, which is stored also if the release fails.
export function replace(frame: mut<Frame>, source: Source, homes: Homes, operation: Write, change: Replacement): void {
    if (!change.throws) {
        for (let position: uint32 = 0; position < change.statements.count(); position += 1) frame.include(change.statements.at(position));
        store(frame, source, homes, operation, change.value);
        return;
    }
    const body = frame.link.tree.block(change.statements);
    frame.enter();
    store(frame, source, homes, operation, change.value);
    const after = frame.leave();
    const end = frame.link.tree.block(after);
    frame.statement(new Protect(body, new Finalized(end)));
}

function store(frame: mut<Frame>, source: Source, homes: Homes, operation: Write, value: Stored): void {
    const slot = wholeSlot(source.code.body, operation.place);
    if (slot !== null) {
        give(frame, source, homes, slot, value);
        return;
    }
    const target = stored(frame, source, operation.place);
    put(frame, target, value);
}

// The destination is computed before the value.
function write(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Write): void {
    const location = storesAddress(source, operation.place);
    if (homes.literal(id)) {
        // The end of the literal takes the values of all fields.
        const part = incoming(frame, source, operation.value, location);
        frame.push(part.value);
        const key = part.key;
        if (key !== null) frame.push(key);
        return;
    }
    const slot = wholeSlot(source.code.body, operation.place);
    if (slot !== null) {
        const value = incoming(frame, source, operation.value, location);
        const from = operation.value;
        const plain = is<Id<Slot>>(from) && homes.placedValue(from) && ownRead(frame, value.value);
        if (homes.read(slot) || !plain) give(frame, source, homes, slot, value);
        return;
    }
    const target = stored(frame, source, operation.place);
    const value = incoming(frame, source, operation.value, location);
    put(frame, target, value);
}

function put(frame: mut<Frame>, target: Stored, value: Stored): void {
    assign(frame, target.value, value.value);
    const key = target.key;
    const next = value.key;
    if (key !== null && next !== null) assign(frame, key, next);
}

// Whether the value is only read from places of the program, and nothing is computed for it.
function ownRead(frame: Frame, value: ExpressionId): boolean {
    let at = value;
    while (true) {
        const row: Expression = frame.link.tree.expressions.at(at);
        if (is<Member>(row)) at = row.object;
        else if (is<Element>(row) && frame.stable(row.index)) at = row.object;
        else return is<Reference>(row);
    }
}

export function transfer(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Transfer): void {
    // They only tell the frontend that a place stays the same.
    if (is<Pin>(operation) || is<Unpin>(operation)) return;
    if (is<Write>(operation)) {
        write(frame, source, homes, id, operation);
    } else if (is<Borrow>(operation)) {
        if (source.named(operation.result) !== null) {
            // The loan is another name of the place.
            const place = placeValue(frame, source, operation.place);
            frame.storage.place(operation.result, place);
            return;
        }
        const loan = lend(frame, source, operation);
        if (!homes.read(operation.result) && ownRead(frame, loan.value)) return;
        if (source.lent(operation.result)) keepPlace(frame, operation.result, loan, lasting(source, homes, operation.place));
        else give(frame, source, homes, operation.result, loan);
    } else if (is<Move>(operation)) {
        const value = held(frame, source, operation.place, operation.result);
        // The variable can receive another loan after this move.
        if (source.lent(operation.result)) keepPlace(frame, operation.result, value, false);
        else give(frame, source, homes, operation.result, value);
    } else {
        const original = source.original(id);
        const old = held(frame, source, original ?? operation.place, operation.result);
        if (!homes.read(operation.result) && ownRead(frame, old.value)) return;
        const slot = source.slot(operation.result);
        const own = slot.content.owned() && original === null && !source.spared(id);
        const value = own ? copied(frame.link, source.layout, slot.type, old.value) : old.value;
        give(frame, source, homes, operation.result, new Stored(value, old.key));
    }
}
