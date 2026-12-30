import { BindingRef } from "@core/bodies/structure";
import { type ExpressionKind, Read } from "@core/bodies/expressions";
import { type borrow, is, type mut } from "@platform/core";
import { createList } from "@platform/list";
import type { Invocation } from "@program/targets/control/bodies";
import {
    type Component,
    Lend,
    Location,
    MoveValue,
    SelectOnly,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { projectionPlace } from "../expressions/places.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

// Nothing is read by a selection alone, unless a store follows it.
export function reachPlace(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): void {
    if (is<SelectOnly>(use.access) && use.mode.read()) {
        return;
    }
    const place: borrow<Location | null> = projectionPlace(page, use);
    if (place !== null) {
        if (is<BindingRef>(place.root)) {
            frame.reachArms(place, is<MoveValue>(use.access) ? null : value, is<Lend>(use.access) ? use.mode : null);
        }
        return;
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
    if (is<Read>(kind) && is<BindingRef>(kind.root)) {
        const whole = new Location(kind.root, createList<Component>());
        frame.reachArms(whole, null, null);
    }
}
