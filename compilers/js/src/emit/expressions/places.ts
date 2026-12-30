import { Read } from "@core/bodies/expressions";
import { payload } from "../cleanup/groups.js";
import { carrierUnsafeCell, carrierWord } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import { kindNever } from "@types/domains/domains";
import { widen, widensByArm } from "../values/union.js";
import { IdList } from "@base/identity/list";
import { BindingRef, Leave } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import type { Expression } from "../../tree/expression.js";
import { integer, list } from "../frame/expression.js";
import { cell } from "../../layout/loans/forms.js";
import { eventAt } from "../frame/events.js";
import { declare, storeSlot } from "../frame/declarations.js";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import { load } from "./result.js";
import {
    CopyValue,
    Deref,
    Lend,
    type Location,
    MoveValue,
    SelectOnly,
    type Use,
} from "@program/targets/control/events";
import {
    ArrayShape,
    FunctionShape,
    HandleShape,
    ListShape,
    ObjectShape,
    ResourceShape,
    ViewShape,
    replaceable,
} from "../../layout/model/shape.js";
import { copied } from "../values/copy.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Address, Stored } from "../frame/address.js";
import { content, passedKey, placeAddress } from "../values/place.js";

// How a consumer takes an operand whole: its value, or for a copy also the original.
export const takesValue: uint32 = 1;
export const takesOriginal: uint32 = 2;

export function takes(frame: Frame, use: Use, what: uint32): boolean {
    const found = frame.direct.lookup(use.expression.position, 0);
    return found !== null && found >= what;
}

export function selectPlace(frame: mut<Frame>, source: Source, use: Use, selected: Stored): Address {
    const field = selected.field;
    if (field !== null) {
        const base = frame.keep(field.base, null);
        return new Address(base, null, field.known, field.companion);
    }
    const key = selected.key;
    if (key !== null) {
        const base = frame.keep(selected.value, null);
        const index = frame.keep(key, null);
        return new Address(base, index, null, null);
    }
    const place: borrow<Location | null> = use.place;
    if (place === null) {
        throw new Error("Missing selected location");
    }
    return placeAddress(frame, source, place);
}

export function wholeBinding(use: Use): BindingRef | null {
    const place: borrow<Location | null> = use.place;
    if (place === null) {
        return null;
    }
    const root = place.root;
    if (
        is<BindingRef>(root) &&
        (rowCount(place.path) === 0 || (rowCount(place.path) === 1 && is<Deref>(rowAt(place.path, 0))))
    ) {
        return root;
    }
    return null;
}

export function keyedLoan(frame: mut<Frame>, source: Source, use: Use, address: Address): Stored {
    if (address.key !== null || address.known !== null) {
        return new Stored(address.base, passedKey(frame.link.tree, address));
    }
    const root = wholeBinding(use);
    if (use.mode.mutable() && root !== null) {
        const home = source.body.binding(root);
        const shape = source.layout.shapes.at(home.type);
        const carrier = source.program.types.carrier(home.type);
        if (
            !home.storage.addressRequired &&
            !home.storage.replacesInput &&
            !home.storage.sharedCell &&
            (is<ObjectShape | ListShape | ArrayShape | FunctionShape | HandleShape | ViewShape>(shape) ||
                (is<ResourceShape>(shape) &&
                    (carrier === null || (!carrierUnsafeCell.same(carrier.kind) && !carrierWord.same(carrier.kind)))))
        ) {
            let items = new IdList<Expression>();
            items.append(address.base);
            const base = list(frame.link.tree, items);
            return new Stored(base, integer(frame.link.tree, 0));
        }
    }
    throw new Error("A keyed loan needs the selected location or a stable object");
}

export function observe(frame: mut<Frame>, source: Source, use: Use, value: Stored, passLocation: boolean): Stored {
    const type = source.body.expression(use.expression).type;
    if (is<SelectOnly>(use.access)) {
        return value;
    }
    if (passLocation && is<Lend>(use.access) && replaceable(source.program.types, type, use.mode.local())) {
        const address = selectPlace(frame, source, use, value);
        return keyedLoan(frame, source, use, address);
    }
    const result =
        value.key === null ? value.value : content(frame.link.tree, new Address(value.value, value.key, null, null));
    const row = source.body.expression(use.expression);
    let loaded = new Stored(result, null);
    if (is<Read>(row.kind)) {
        const root = row.kind.root;
        if (is<BindingRef>(root)) {
            loaded = represented(frame, source, source.body.binding(root).type, type, loaded);
        }
    }
    // Nobody receives a discarded value, so it needs no copy of its own.
    const original = takes(frame, use, takesOriginal);
    if (!is<CopyValue>(use.access) || original || (use.discarded && use.save === null)) {
        return loaded;
    }
    return new Stored(copied(frame.link, source.layout, type, loaded.value), null);
}

export function represented(frame: mut<Frame>, source: Source, from: TypeId, target: TypeId, value: Stored): Stored {
    if (value.key !== null || from.same(target) || source.program.types.kind(from).same(kindNever)) {
        return value;
    }
    const input = widensByArm(source.layout, from, target) ? frame.keep(value.value, null) : value.value;
    return new Stored(widen(frame.link.tree, source, from, target, input), null);
}

export function save(frame: mut<Frame>, source: Source, use: Use, value: Stored): Stored {
    const id = use.save;
    if (id === null) {
        return value;
    }
    const slot = frame.homes.key(id);
    const home = source.body.binding(id);
    const boxed = cell(source.program.types, home);
    let ready = value;
    if (value.key !== null && (slot === null || boxed)) {
        const item = content(frame.link.tree, new Address(value.value, value.key, null, null));
        ready = new Stored(item, null);
    }
    if (home.mode.owned()) {
        ready = represented(frame, source, source.body.expression(use.expression).type, home.type, ready);
    }
    if (frame.homes.unnamed(id)) {
        ready = lentName(frame, source, use, ready);
        if (home.mode.owned() && ready.key === null && taken(frame, source, use, id)) {
            return ready;
        }
        if (standsFor(frame, source, use, id, ready)) {
            const loaded = load(frame, ready);
            frame.homes.alias(id, ready.value, ready.key, loaded);
            return ready;
        }
        frame.homes.restore(id);
    }
    establish(frame, source, use, id, ready);
    if (boxed) {
        return new Stored(frame.homes.value(id), null);
    }
    return new Stored(frame.homes.base(id), value.key === null ? null : slot);
}

// The loan of a whole owned local forbids a replacement of it, so its name can be repeated.
function lentName(frame: mut<Frame>, source: Source, use: Use, value: Stored): Stored {
    const place: borrow<Location | null> = use.place;
    if (!is<Lend>(use.access) || place === null || rowCount(place.path) !== 0 || value.key !== null) {
        return value;
    }
    const root = place.root;
    if (!is<BindingRef>(root) || !source.body.binding(root).mode.owned() || !frame.link.tree.isName(value.value)) {
        return value;
    }
    return new Stored(frame.link.tree.steady(value.value), null);
}

// The consumer uses the operand at once, and nothing else reads its home.
function taken(frame: Frame, source: Source, use: Use, id: BindingRef): boolean {
    return (
        !is<Lend>(use.access) &&
        takes(frame, use, is<SelectOnly>(use.access) ? takesOriginal : takesValue) &&
        (!source.layout.releasing.has(source.body.binding(id).type) || !source.ends(id))
    );
}

// Whether a value that can be repeated is as good as a declaration of the home.
function standsFor(frame: Frame, source: Source, use: Use, id: BindingRef, value: Stored): boolean {
    const home = source.body.binding(id);
    const key = value.key;
    const tree: borrow<Tree> = frame.link.tree;
    if (!tree.repeatable(value.value) || (key !== null && !tree.repeatable(key))) {
        return false;
    }
    if (pendingOperand(frame, source, use, id) || (frame.homes.key(id) === null) !== (key === null)) {
        return false;
    }
    if (!home.mode.owned()) {
        return is<Lend>(use.access);
    }
    return !home.mutable && (!is<MoveValue>(use.access) || !tree.isName(value.value));
}

function pendingOperand(frame: Frame, source: Source, use: Use, id: BindingRef): boolean {
    const handoff = eventAt(source.body, use.handoff);
    if (!handoff.reachable || !is<Leave>(handoff.phase)) {
        return false;
    }
    const destination = payload(handoff);
    return destination !== null && destination.position === id.position;
}

export function establish(frame: mut<Frame>, source: Source, use: Use, id: BindingRef, value: Stored): void {
    const saved = use.save;
    if (saved !== null && saved.position === id.position) {
        const pending = pendingOperand(frame, source, use, id);
        if (pending || frame.armDepth !== 0) {
            if (value.key !== null || value.value.position !== frame.homes.value(id).position) {
                storeSlot(frame, source, id, value, pending);
            }
            return;
        }
    }
    declare(frame, source, id, value);
}
