import { Id } from "../../src/base/identity/id.js";
import { RequirementTarget, SlotTarget } from "../../src/core/operations/call.js";
import type { InstanceKey } from "../../src/core/storage/key.js";
import { Witnesses, StringJoin } from "../../src/instances/witnesses.js";
import type { Declaration } from "../../src/names/declarations/declaration.js";
import { is, type uint32 } from "../../src/platform/core.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { TypeRange, type TypeRow } from "../../src/types/rows/type-rows.js";

function use(owner: uint32, head: uint32, signature: uint32, args: uint32, scalar: boolean): RequirementTarget {
    const source: Id<Node> | Id<TypeRow> = scalar ? new Id<Node>(head) : new Id<TypeRow>(head);
    return new RequirementTarget(
        new Id<TypeRow>(owner),
        new Id<Declaration>(5),
        new TypeRange(args, 0, 1, false, false),
        source,
        new Id<TypeRow>(signature),
    );
}

export function distinct(): boolean {
    let selected = new Witnesses();
    const first = use(3, 7, 11, 4, false);
    const scalar = use(3, 7, 11, 4, true);
    const other = use(3, 7, 12, 4, false);
    selected.remember(first, new SlotTarget(8));
    if (selected.lookup(scalar) !== null || selected.lookup(other) !== null) {
        return false;
    }
    selected.remember(scalar, new Id<InstanceKey>(13));
    selected.remember(other, new StringJoin());
    const slot = selected.at(first);
    const key = selected.at(scalar);
    return (
        is<SlotTarget>(slot) &&
        slot.position === 8 &&
        is<Id<InstanceKey>>(key) &&
        key.position === 13 &&
        is<StringJoin>(selected.at(other))
    );
}

export function applications(): boolean {
    let selected = new Witnesses();
    selected.remember(use(3, 7, 11, 4, false), new StringJoin());
    return (
        selected.lookup(use(2, 7, 11, 4, false)) === null &&
        selected.lookup(use(3, 6, 11, 4, false)) === null &&
        selected.lookup(use(3, 7, 11, 5, false)) === null &&
        is<StringJoin>(selected.at(use(3, 7, 11, 4, false)))
    );
}
