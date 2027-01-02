// The arrows of functions with parameters. One body serves several applications of a function, and its arrows serve them too.
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type ExpressionKind, FunctionValue } from "@core/bodies/expressions";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Host, type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Representatives } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";

// By arrow: the one that is written for it, which is the arrow at the same place of the body that is written.
export function writtenArrows(program: Program, selected: Selection, groups: Representatives): Uint32Vector {
    let result = zeros(program.closures());
    for (let i: uint32 = 0; i < result.count(); i += 1) {
        result.replace(i, i);
    }
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const first = groups.routine(new Id<InstanceKey>(i)).position;
        if (first !== i && selected.facts.index.body(i)) {
            const member = selected.body(i, new Host());
            pair(selected, member, selected.body(first, new Host()), result);
        }
    }
    return move(result);
}

function pair(selected: Selection, member: SelectedBody, first: SelectedBody, result: mut<Uint32Vector>): void {
    for (let i: uint32 = 0; i < member.expressionCount(); i += 1) {
        const row = member.expression(member.expressionRef(i));
        const arrow = row.reachable ? arrowOf(member, i) : null;
        if (arrow === null) {
            continue;
        }
        const written = i < first.expressionCount() ? arrowOf(first, i) : null;
        if (written === null) {
            throw new Error("Two applications with one body create different functions");
        }
        result.replace(arrow.position, written.position);
        const bodies: borrow<BodyList> = selected.facts.bodies;
        const inner = selected.body(bodies.closure(arrow), new Host());
        pair(selected, inner, selected.body(bodies.closure(written), new Host()), result);
    }
}

function arrowOf(body: SelectedBody, position: uint32): Id<ClosureKey> | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(
        body.expressionRef(position),
    ).kind;
    if (!is<FunctionValue<Use>>(kind)) {
        return null;
    }
    const id = kind.functionId;
    return is<Id<ClosureKey>>(id) ? id : null;
}
