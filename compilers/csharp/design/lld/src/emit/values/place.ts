import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Component } from "@program/targets/control/events";

/** [lld] Append one native member, selected arm, dereference or already checked index to the prepared receiver. The caller owns path order and backing. */
export function projection(frame: mut<Frame>, source: Source, part: Component, receiver: uint32): uint32 {
    design();
}

/** [lld] Follow the typed owner for an indirect receiver before selecting the native field. */
export function fieldOf(frame: mut<Frame>, receiver: uint32, position: uint32): uint32 {
    design();
}

/** [lld] Read scalar bits or the actual arm of a sum descriptor. An absent arm has no payload address. Preserve receiver evaluation. */
export function armOf(frame: mut<Frame>, source: Source, receiver: uint32, arm: TypeId): uint32 {
    design();
}
