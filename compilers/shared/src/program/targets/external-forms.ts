// The native operations that one body can call for every application of its class.
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type ExternalId, ExternalKey } from "../../core/storage/key.js";
import { Error, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

// Closed evidence is retained even when the writer proves the same native
// link. The declaration fixes parameter obligations and safety conditions.
// Whether the work or the end of a result can fail is not compared: the same
// rule states it, and an application only clears it when its result has no work.
function sameExternal(program: Program, id: ExternalId, first: ExternalId): boolean {
    const left = program.external(id);
    const right = program.external(first);
    const pattern = left.pattern;
    const other = right.pattern;
    if (
        pattern === null ||
        other === null ||
        !pattern.same(other) ||
        !left.origin.node.same(right.origin.node) ||
        left.overload !== right.overload ||
        left.rules.id !== right.rules.id ||
        left.rules.unsafe !== right.rules.unsafe
    ) {
        return false;
    }
    const a = left.signature;
    const b = right.signature;
    if (
        a.receiver !== b.receiver ||
        a.inputs.count !== b.inputs.count ||
        !a.content.same(b.content) ||
        !a.origins.same(b.origins)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < a.inputs.count; i += 1) {
        const input = program.input(program.at(a.inputs, i));
        if (!input.content.same(program.input(program.at(b.inputs, i)).content)) {
            return false;
        }
    }
    const x = left.rules.effects;
    const y = right.rules.effects;
    const end = x.ends;
    const otherEnd = y.ends;
    return (
        x.mayFail === y.mayFail &&
        (end === null ? otherEnd === null : otherEnd !== null && end === otherEnd) &&
        x.independent === y.independent &&
        x.needsExecutor === y.needsExecutor &&
        x.statedWork === y.statedWork &&
        x.fixed === y.fixed &&
        x.noResultCalls === y.noResultCalls &&
        (left.deviceBody === null) === (right.deviceBody === null)
    );
}

export class ExternalForms {
    private readonly entries: PairIndex;
    private settled: PairIndex;

    constructor(program: Program, proposed: PairIndex) {
        let entries = new PairIndex();
        for (let i: uint32 = 0; i < proposed.count(); i += 1) {
            const id = new Id<ExternalKey>(proposed.leftAt(i));
            const first = new Id<ExternalKey>(proposed.valueAt(i));
            const root = proposed.lookup(first.position, 0);
            if (proposed.rightAt(i) !== 0 || root === null || root !== first.position) {
                throw new Error("Missing native operation representative");
            }
            if (sameExternal(program, id, first)) {
                entries.insert(id.position, 0, first.position);
            }
        }
        this.entries = move(entries);
        this.settled = new PairIndex();
    }

    representative(id: ExternalId): ExternalId | null {
        const first = this.entries.lookup(id.position, 0);
        return first === null ? null : new Id<ExternalKey>(first);
    }

    // The native call is the same whether or not an application needs the executor: the operation only keeps its inputs
    // and ends none of them.
    settle(this: mut<ExternalForms>, id: ExternalId): void {
        this.settled.insert(id.position, 0, 1);
    }

    takesExecutor(id: ExternalId): boolean {
        return this.settled.lookup(id.position, 0) === null;
    }
}

// A native form can have both calling conventions. Choose one representative
// for each, irrespective of which application the target encountered first.
export function selectedLinks(program: Program, selected: Selection, links: ExternalForms | null): PairIndex {
    let result = new PairIndex();
    if (links === null) {
        return move(result);
    }
    let heads = new PairIndex();
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const id = new Id<ExternalKey>(i);
        const first = links.representative(id);
        if (first !== null) {
            const mode: uint32 = links.takesExecutor(id) && selected.facts.needsExecutorExternal(id) ? 1 : 0;
            const prior = heads.insert(first.position, mode, i);
            result.insert(i, 0, prior ?? i);
        }
    }
    return move(result);
}
