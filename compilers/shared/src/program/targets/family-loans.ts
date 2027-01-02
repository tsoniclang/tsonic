import type { BodyList } from "../rows/body-list.js";
import type { PublishedExpression } from "./control/bodies.js";
import type { TemplateTypes } from "../../core/bodies/body.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Written } from "./publication/written.js";
import { BindingRef } from "../../core/bodies/structure.js";
import { LoanPeers } from "./selection/storage.js";
import { Call } from "../../core/bodies/expressions.js";
import { type InstanceKey, RequirementKey } from "../../core/storage/key.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { Program } from "../rows/program.js";
import { Host, type Invocation, Result, type SelectedBody, type Storage, type Target } from "./control/bodies.js";
import type { Use } from "./control/events.js";
import type { Selection } from "./publication/select.js";

function family(peers: mut<LoanPeers>, a: SelectedBody, b: SelectedBody, written: Written): void {
    peers.join(a.signature.result.loanNode, b.signature.result.loanNode);
    for (let i: uint32 = 0; i < rowCount(a.bindings); i += 1) {
        const left = rowAt(a.bindings, i);
        if (left.declared !== null) {
            const source = new BindingRef(a.owner, i);
            const target = written.binding(b.id, source);
            if (target !== null) {
                peers.join(left.storage.loanNode, b.binding(target).storage.loanNode);
            }
        }
    }
}

function witness(peers: mut<LoanPeers>, a: SelectedBody, b: SelectedBody): void {
    peers.join(a.signature.result.loanNode, b.signature.result.loanNode);
    const left = a.signature.receiver;
    const right = b.signature.receiver;
    if (left !== null && right !== null) {
        peers.join(a.binding(left).storage.loanNode, b.binding(right).storage.loanNode);
    }
    for (let i: uint32 = 0; i < rowCount(a.signature.parameters); i += 1) {
        const x = a.binding(rowAt(a.signature.parameters, i));
        const y = b.binding(rowAt(b.signature.parameters, i));
        peers.join(x.storage.loanNode, y.storage.loanNode);
    }
}

export function familyLoans(program: Program, selected: Selection, written: Written): PairIndex {
    let peers = new LoanPeers();
    let witnesses = new PairIndex();
    const bodies: borrow<BodyList> = selected.facts.bodies;
    for (let i: uint32 = 0; i < bodies.count; i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const open: borrow<TemplateTypes | null> = bodies.code(program, i).body.rows.template;
        if (open === null) {
            continue;
        }
        const body = selected.body(i, new Host());
        const first = written.form(bodies.identity(i));
        family(peers, written.body(selected, first), body, written);
        for (let j: uint32 = 0; j < rowCount(open.calls); j += 1) {
            const key = rowAt(open.calls, j);
            if (!is<RequirementKey>(key)) {
                continue;
            }
            const expression = body.expression(body.expressionRef(j));
            const call: borrow<PublishedExpression> = expression.kind;
            if (!expression.reachable || !is<Call<Use, Invocation>>(call) || !is<Host>(call.target.domain)) {
                continue;
            }
            const target: borrow<Target> = call.target.target;
            if (!is<Id<InstanceKey>>(target) || !selected.facts.index.body(target.position)) {
                continue;
            }
            const prior = witnesses.insert(key.contract.position, key.member.position, target.position);
            if (prior !== null && prior !== target.position) {
                witness(peers, selected.body(prior, new Host()), selected.body(target.position, new Host()));
            }
        }
    }
    return peers.close(selected.facts.storage, selected.facts.loans);
}

// What this application alone stores: 1 a loan, 2 an interface loan. The joined bits belong to the written definition.
export function applicationLoan(place: Storage | Result): uint32 {
    if (is<Result>(place)) {
        return loanBits(place.storedLoan, place.interfaceLoan);
    }
    return loanBits(place.storedLoan, place.interfaceLoan);
}

function loanBits(stored: boolean, lent: boolean): uint32 {
    const first: uint32 = stored ? 1 : 0;
    return lent ? first + 2 : first;
}
