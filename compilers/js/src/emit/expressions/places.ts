import { type borrow, Error, is, type mut } from "@platform/core";
import { CopyValue, Lend, type Location, SelectOnly, type Use } from "@program/targets/control/events";
import { replaceable } from "../../layout/model/shape.js";
import { Constant } from "../../tree/statement.js";
import { copied } from "../adapters/helper.js";
import { named } from "../frame/bindings.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Address, content, passedKey, placeAddress, Stored } from "../values/place.js";

export function selectPlace(frame: mut<Frame>, source: Source, place: Location): Address {
    return placeAddress(frame, source, place);
}

export function observe(frame: mut<Frame>, source: Source, use: Use, value: Stored, location: boolean): Stored {
    const type = source.body.expression(use.expression).type;
    const where: borrow<Location | null> = use.place;
    if (is<SelectOnly>(use.access)) {
        return value;
    }
    if (location && is<Lend>(use.access) && replaceable(source.program.types, type, use.mode.local())) {
        if (value.key !== null) {
            return value;
        }
        if (where === null) {
            throw new Error("Selected loan has no backing location");
        }
        const address = selectPlace(frame, source, where);
        return new Stored(address.base, passedKey(frame.link.tree, address));
    }
    const result =
        value.key === null ? value.value : content(frame.link.tree, new Address(value.value, value.key, null));
    return new Stored(is<CopyValue>(use.access) ? copied(frame.link, source.layout, type, result) : result, null);
}

export function save(frame: mut<Frame>, source: Source, use: Use, value: Stored): Stored {
    const id = use.save;
    if (id === null) {
        return value;
    }
    const base = frame.homes.base(id);
    const baseName = named(frame.link, base);
    frame.statement(new Constant(baseName, value.value));
    const key = value.key;
    if (key === null) {
        return new Stored(base, null);
    }
    const slot = frame.homes.key(id);
    if (slot === null) {
        throw new Error("Selected saved location lost its key");
    }
    const slotName = named(frame.link, slot);
    frame.statement(new Constant(slotName, key));
    return new Stored(base, slot);
}
