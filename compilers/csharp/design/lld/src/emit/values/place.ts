import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Component } from "@program/targets/control/events";

/** [lld] Append one native member, selected arm, dereference or already checked index to the prepared receiver. The caller owns path order and backing. */
export function projection(frame: mut<Frame>, source: Source, part: Component, receiver: uint32): uint32 {
    design();
}
