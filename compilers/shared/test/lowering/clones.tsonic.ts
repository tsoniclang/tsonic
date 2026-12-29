import { Id } from "../../src/base/identity/id.js";
import { Call, Cast, Construct, Initializer, TypeTest } from "../../src/core/bodies/expressions.js";
import type { Child } from "../../src/core/bodies/links.js";
import { Branch, ReturnValue, Sequence } from "../../src/core/bodies/statements.js";
import { BodyStamps, ExpressionRef, Install, Invoke } from "../../src/core/bodies/structure.js";
import type { Target } from "../../src/core/operations/call.js";
import { type InstanceId, type InstanceKey } from "../../src/core/storage/key.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import { cloneBody, type Components } from "../../src/lowering/places/clones.js";
import { Error, is, type uint32 } from "../../src/platform/core.js";
import { rowAt, rowCount } from "../../src/platform/list.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import type { TypeId, TypeRow } from "../../src/types/rows/type-rows.js";

class Parts implements Components {
    private readonly size: uint32;

    constructor(size: uint32) {
        this.size = size;
    }
    count(): uint32 {
        return this.size;
    }
    type(position: uint32): TypeId {
        return new Id<TypeRow>(position + 2);
    }
    lent(position: uint32): boolean {
        return position === 2;
    }
    target(position: uint32): InstanceId | null {
        return position === 1 ? new Id<InstanceKey>(0) : null;
    }
}

export function copyBodies(): boolean {
    let stamps = new BodyStamps();
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const type = new Id<TypeRow>(1);
    const empty = cloneBody(stamps, origin, type, new Parts(0), null);
    const copy = cloneBody(stamps, origin, type, new Parts(3), null);
    const sum = cloneBody(stamps, origin, type, new Parts(2), new Id<TypeRow>(0));
    const tree = copy.structure();
    const union = sum.structure();
    const record = rowAt(tree.expressions, 0);
    if (!is<Construct<Child>>(record.kind) || rowCount(record.kind.parts) !== 3) {
        return false;
    }
    for (let i: uint32 = 0; i < 3; i += 1) {
        const part = rowAt(record.kind.parts, i);
        if (
            !is<Initializer<Child>>(part) ||
            part.position !== i ||
            !is<Install>(rowAt(rowAt(tree.expressions, 0).site.phases, part.install.phase))
        ) {
            return false;
        }
        if (i === 1) {
            const call = rowAt(tree.expressions, part.value.expression.position);
            if (
                !is<Call<Child, Target>>(call.kind) ||
                rowCount(call.kind.inputs) !== 1 ||
                !is<Invoke>(rowAt(call.site.phases, call.kind.invoke.phase))
            ) {
                return false;
            }
        }
    }
    const first = rowAt(union.statements, 1);
    if (!is<Branch<Child>>(first.kind) || first.kind.test.decision === null) {
        return false;
    }
    const point = rowAt(union.links, 0).point.node;
    if (!is<ExpressionRef>(point)) {
        throw new Error("Test must have an expression point");
    }
    return (
        empty.structure().owner.serial !== tree.owner.serial &&
        tree.owner.serial !== union.owner.serial &&
        rowCount(empty.structure().expressions) === 1 &&
        rowCount(empty.structure().links) === 3 &&
        is<Sequence>(rowAt(tree.statements, 0).kind) &&
        is<ReturnValue<Child>>(rowAt(tree.statements, 1).kind) &&
        rowCount(tree.links) === copy.rows.operations.count() &&
        rowCount(union.links) === sum.rows.operations.count() &&
        point.position === first.kind.test.expression.position &&
        is<TypeTest<Child>>(rowAt(union.expressions, point.position).kind) &&
        is<Cast<Child>>(rowAt(union.expressions, 3).kind) &&
        rowCount(union.statements) === 4
    );
}
