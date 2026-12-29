import { is } from "@platform/core";
import { rowCount } from "@platform/list";
import { type Component, FieldPath, SavedIndex, type Use } from "@program/targets/control/events";
import type { Binding } from "@program/targets/control/bodies";

export function directRead(binding: Binding, use: Use): boolean {
    return (
        use.mode.read() &&
        !binding.storage.requiresBacking &&
        !binding.storage.escapes &&
        !binding.storage.addressRequired &&
        !binding.storage.sharedCell &&
        rowCount(use.support) === 0
    );
}

export function keyed(part: Component): boolean {
    return is<FieldPath>(part) || is<SavedIndex>(part);
}
