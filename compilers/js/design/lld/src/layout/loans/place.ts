/** [lld] Choose the JS representation of a projection without computing new connections among loans. */
import { design } from "../../../design.js";
import type { Component, Use } from "@program/targets/control/events";
import type { Binding } from "@program/targets/control/bodies";

/** [lld] A read can use its scalar value only without storage.requiresBacking and while all required support, identity and storage obligations hold. Retain a returned loan's backing. */
export function directRead(binding: Binding, use: Use): boolean {
    design();
}

/** [lld] Distinguish fixed members, saved indices, arm payloads and dereferences for the selected location ABI. */
export function keyed(part: Component): boolean {
    design();
}
