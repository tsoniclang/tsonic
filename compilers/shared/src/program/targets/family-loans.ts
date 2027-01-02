import type { TemplateTypes } from "../../core/bodies/body.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { LoanPeers } from "./selection/storage.js";
import { Call, type ExpressionKind } from "../../core/bodies/expressions.js";
import { type InstanceKey, RequirementKey } from "../../core/storage/key.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { Program } from "../rows/program.js";
import { Host, type Invocation, Result, type SelectedBody, type Storage, type Target } from "./control/bodies.js";
import type { Use, Suspension } from "./control/events.js";
import type { Selection } from "./publication/select.js";

function family(peers: mut<LoanPeers>, a: SelectedBody, b: SelectedBody): void {
    peers.join(a.signature.result.loanNode, b.signature.result.loanNode);
    for (let i: uint32 = 0; i < rowCount(a.bindings); i += 1) {
        const left = rowAt(a.bindings, i);
        if (left.declared !== null) {
            peers.join(left.storage.loanNode, rowAt(b.bindings, i).storage.loanNode);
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

export class RequirementFailures {
    private members: PairIndex;
    private calls: PairIndex;

    constructor() {
        this.members = new PairIndex();
        this.calls = new PairIndex();
    }
    include(this: mut<RequirementFailures>, key: RequirementKey, family: uint32, position: uint32): void {
        this.members.insert(key.contract.position, key.member.position, 1);
        this.calls.insert(family, position, 1);
    }
    member(key: RequirementKey): boolean {
        return this.members.lookup(key.contract.position, key.member.position) !== null;
    }
    call(family: uint32, position: uint32): boolean {
        return this.calls.lookup(family, position) !== null;
    }
}

export function familyLoans(
    program: Program,
    selected: Selection,
    routines: Uint32Vector,
    failures: mut<RequirementFailures>,
): PairIndex {
    let peers = new LoanPeers();
    let witnesses = new PairIndex();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const open: borrow<TemplateTypes | null> = program.instance(new Id<InstanceKey>(i)).code.body.rows.template;
        if (open === null) {
            continue;
        }
        const body = selected.body(i, new Host());
        const first = routines.at(i);
        if (first !== i) {
            family(peers, selected.body(first, new Host()), body);
        }
        for (let j: uint32 = 0; j < rowCount(open.calls); j += 1) {
            const key = rowAt(open.calls, j);
            if (!is<RequirementKey>(key)) {
                continue;
            }
            const expression = body.expression(body.expressionRef(j));
            const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
            if (!expression.reachable || !is<Call<Use, Invocation>>(call) || !is<Host>(call.target.domain)) {
                continue;
            }
            const target: borrow<Target> = call.target.target;
            if (!is<Id<InstanceKey>>(target) || !selected.facts.index.body(target.position)) {
                continue;
            }
            if (call.target.fails) {
                failures.include(key, first, j);
            }
            const prior = witnesses.insert(key.contract.position, key.member.position, target.position);
            if (prior !== null && prior !== target.position) {
                witness(peers, selected.body(prior, new Host()), selected.body(target.position, new Host()));
            }
        }
    }
    return peers.close(selected.facts.storage, selected.facts.loans);
}

// What this application alone stores: 1 a loan, 2 an interface loan. Representatives answers for all that share a body.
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
