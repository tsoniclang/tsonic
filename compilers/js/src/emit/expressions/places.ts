import { Read } from "@core/bodies/expressions";
import { Declare, type StatementKind } from "@core/bodies/statements";
import type { Types } from "@types/formation/formation";
import { quiet } from "../cleanup/entries.js";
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
import { eventAt, loopLimit } from "../frame/events.js";
import { declare, storeSlot } from "../frame/declarations.js";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import { enclosed, load } from "./result.js";
import {
    CopyValue,
    Deref,
    type Event,
    type ItemDelivery,
    Lend,
    type Location,
    MoveValue,
    SelectOnly,
    type Suspension,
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

// How a consumer takes an operand whole: its value, or also the original of a copy and a loan
// that ends with the consumer, or the place itself.
export const takesValue: uint32 = 1;
export const takesOriginal: uint32 = 2;
export const takesPlace: uint32 = 3;

export function takes(frame: Frame, use: Use, what: uint32): boolean {
    const found = frame.direct.lookup(use.expression.position, 0);
    return found !== null && found >= what;
}

export function selectPlace(frame: mut<Frame>, source: Source, use: Use, selected: Stored): Address {
    const field = selected.field;
    if (field !== null) {
        const base = frame.keep(field.base, "base");
        return new Address(base, null, field.known, field.companion);
    }
    const key = selected.key;
    if (key !== null) {
        const base = frame.keep(selected.value, "base");
        const index = frame.keep(key, "index");
        return new Address(base, index, null, null);
    }
    const place: borrow<Location | null> = source.body.place(use);
    if (place === null) {
        throw new Error("Missing selected location");
    }
    return placeAddress(frame, source, place);
}

export function wholeBinding(source: Source, use: Use): BindingRef | null {
    const place: borrow<Location | null> = source.body.place(use);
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
    const root = wholeBinding(source, use);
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
        if (address.key === null && address.known === null && takes(frame, use, takesPlace)) {
            return new Stored(address.base, null);
        }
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
    const input = widensByArm(source.layout, from, target) ? frame.keep(value.value, "value") : value.value;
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
        const name = lentName(frame, source, use, ready);
        if (home.mode.owned() && name.key === null && taken(frame, source, use, id)) {
            return name;
        }
        if (standsFor(frame, source, use, id, name)) {
            const loaded = load(frame, name);
            frame.homes.alias(id, name.value, name.key, loaded);
            return name;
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
    const place: borrow<Location | null> = source.body.place(use);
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
    const home = source.body.binding(id);
    const types: borrow<Types> = source.program.types;
    if (is<Lend>(use.access) && (cell(types, home) || replaceable(types, home.type, use.mode.local()))) {
        return false;
    }
    return (
        takes(frame, use, is<Lend | SelectOnly>(use.access) ? takesOriginal : takesValue) &&
        (!source.layout.releasing.has(home.type) ||
            !source.ends(id) ||
            frame.limits.at(home.scope.position) === loopLimit)
    );
}

// The local of the declaration that takes the operand, if the operation itself can declare it.
export function declaredBy(frame: Frame, source: Source, use: Use, event: Event): BindingRef | null {
    const id = frame.declaring;
    if (id === null || frame.armDepth !== 0 || is<CopyValue>(use.access)) {
        return null;
    }
    const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = source.body.statement(id).kind;
    if (!is<Declare<Use>>(kind)) {
        return null;
    }
    const initial: borrow<Use | null> = kind.initial;
    if (initial === null || initial.expression.position !== use.expression.position) {
        return null;
    }
    const local = kind.binding;
    const home = source.body.binding(local);
    if (
        !home.mode.owned() ||
        home.mutable ||
        cell(source.program.types, home) ||
        frame.homes.key(local) !== null ||
        home.type.position !== source.body.expression(use.expression).type.position
    ) {
        return null;
    }
    const saved = use.save;
    const passes = saved === null || (frame.homes.unnamed(saved) && taken(frame, source, use, saved));
    return passes && quiet(frame, source, use.observe) && !enclosed(frame, source, event) ? local : null;
}

// Whether a value that can be repeated is as good as a declaration of the home.
function standsFor(frame: Frame, source: Source, use: Use, id: BindingRef, value: Stored): boolean {
    const home = source.body.binding(id);
    const key = value.key;
    const tree: borrow<Tree> = frame.link.tree;
    if (!tree.repeatable(value.value) || (key !== null && !tree.repeatable(key))) {
        return false;
    }
    if (pendingOperand(frame, source, use, id) || (key !== null && frame.homes.key(id) === null)) {
        return false;
    }
    if (!home.mode.owned()) {
        return true;
    }
    // The end of the home can stand after the arm, where a name of the arm is unknown.
    if (frame.armDepth !== 0 && source.layout.releasing.has(home.type) && source.ends(id)) {
        return false;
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
