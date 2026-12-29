import { cell } from "../../layout/loans/forms.js";
import { declare } from "../frame/bindings.js";
import { type borrow, Error, is, type mut } from "@platform/core";
import { CopyValue, Lend, type Location, SelectOnly, type Use } from "@program/targets/control/events";
import { replaceable } from "../../layout/model/shape.js";
import { copied } from "../adapters/helper.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Address, content, passedKey, placeAddress, Stored } from "../values/place.js";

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

export function observe(frame: mut<Frame>, source: Source, use: Use, value: Stored, passLocation: boolean): Stored {
    const type = source.body.expression(use.expression).type;
    if (is<SelectOnly>(use.access)) {
        return value;
    }
    if (passLocation && is<Lend>(use.access) && replaceable(source.program.types, type, use.mode.local())) {
        const address = selectPlace(frame, source, use, value);
        return new Stored(address.base, passedKey(frame.link.tree, address));
    }
    const result =
        value.key === null ? value.value : content(frame.link.tree, new Address(value.value, value.key, null, null));
    return new Stored(is<CopyValue>(use.access) ? copied(frame.link, source.layout, type, result) : result, null);
}

export function save(frame: mut<Frame>, source: Source, use: Use, value: Stored): Stored {
    const id = use.save;
    if (id === null) {
        return value;
    }
    const slot = frame.homes.key(id);
    const boxed = cell(source.body.binding(id));
    if (value.key !== null && (slot === null || boxed)) {
        const item = content(frame.link.tree, new Address(value.value, value.key, null, null));
        declare(frame, source, id, new Stored(item, null));
    } else {
        declare(frame, source, id, value);
    }
    if (boxed) {
        return new Stored(frame.homes.value(id), null);
    }
    return new Stored(frame.homes.base(id), value.key === null ? null : slot);
}
