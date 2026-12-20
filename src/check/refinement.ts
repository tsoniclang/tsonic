import type { NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut } from "../platform/core.js";
import type { Syntax } from "../syntax/tree.js";
import type { Partition, Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { type BranchOutcome, Refinement } from "./operations.js";

export class Edges {
    readonly outcome: BranchOutcome;
    readonly refinement: Refinement | null;

    constructor(outcome: BranchOutcome, refinement: Refinement | null) {
        this.outcome = outcome;
        this.refinement = refinement;
    }
}

function edges(syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: Types,
    subject: NodeId, partition: Partition, positive: boolean): Edges {
    const whenTrue = positive ? partition.matched : partition.remaining;
    const whenFalse = positive ? partition.remaining : partition.matched;
    const outcome = types.kind(whenTrue) === "Never" ? "Else" : types.kind(whenFalse) === "Never" ? "Then" : "Either";
    const place = builder.action(syntax.ungroup(subject));
    if (place?.kind === "LocalRead") return new Edges(outcome, new Refinement(place.local, place.storage, whenTrue, whenFalse));
    if (place?.kind === "ParameterRead") {
        return new Edges(outcome, new Refinement(syntax.parameter(owner, place.parameter), place.storage, whenTrue, whenFalse));
    }
    return new Edges(outcome, null);
}

export function testEdges(syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: mut<Types>, test: NodeId,
    reports: mut<Reports>): Edges | null {
    let node = syntax.ungroup(test);
    let positive = true;
    while (syntax.kind(node) === "LogicalNot") {
        positive = !positive;
        node = syntax.ungroup(syntax.child(node, 0));
    }
    const action = builder.action(node);
    if (action?.kind === "TypeTest") {
        return edges(syntax, builder, owner, types, syntax.argument(node, 0), action.partition, positive);
    }
    if (action?.kind !== "Equal" && action?.kind !== "NotEqual") return null;
    const first = syntax.ungroup(syntax.child(node, 0));
    const second = syntax.ungroup(syntax.child(node, 1));
    const subject = builder.action(first)?.kind === "Absence" ? second : builder.action(second)?.kind === "Absence" ? first : null;
    if (subject === null) return null;
    const read = builder.action(subject);
    if (read === null) throw new Error("Missing tested operand");
    const partition = types.partition(read.type, types.primitive("Absence"), reports, syntax.span(node));
    if (partition === null) return null;
    return edges(syntax, builder, owner, types, subject, partition, (action.kind === "Equal") === positive);
}

export function applyEdge(writes: mut<Initialization>, types: Types, refinement: Refinement | null, first: boolean): void {
    if (refinement === null) return;
    const type = first ? refinement.whenTrue : refinement.whenFalse;
    if (types.kind(type) !== "Never") writes.refine(refinement.binding, refinement.storage, type);
}
