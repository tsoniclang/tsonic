import { Declare, type StatementKind } from "@core/bodies/statements";
import { type ExpressionKind, FunctionValue } from "@core/bodies/expressions";
import type { Dispatch } from "@program/targets/selection/dispatch";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Input } from "@core/storage/signature";
import { Host, type Invocation } from "@program/targets/control/bodies";
import type { ClosureId, ClosureKey, DeliveryKey } from "@core/storage/key";
import type { Graph } from "@base/order/graph";
import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { pointer, viewAddress } from "./loan.js";
import type { Selection } from "@program/targets/control/select";
import { kindCallable, kindInterface, kindTask, steps } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import { type borrow, is, type mut, type uint32, move } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";

export function environmentName(id: ClosureId): string {
    return concat("Captures", decimal(id.position));
}

// One variant per checked environment. Reachability and representation
// are selected before rendering, independently of the module order.
function ordinary(program: Program, type: TypeId): boolean {
    const result = program.types.kind(program.types.resultType(type));
    return !result.same(kindTask) && !steps(result) && program.types.resultBinding(type).count() === 0;
}

// Only the private synchronous convention is a Rust function pointer.
// The checked supplier set and the reachable ownership graph are shared.
export function functionStorage(program: Program, selected: Selection, type: TypeId): boolean {
    const dispatch: borrow<Dispatch> = selected.facts.dispatch;
    for (let i: uint32 = 0; i < dispatch.callableCount(); i += 1) {
        if (dispatch.seenType(i).same(type)) {
            return true;
        }
    }
    return (
        program.callableOnce(type) ||
        !selected.facts.environmentFree(type) ||
        selected.facts.outside.crosses(type) ||
        !ordinary(program, type)
    );
}

// The arrows whose every use is a direct call. Such an environment is a struct of its own and never a value of the function type.
function calledOnly(selected: Selection): PairIndex {
    let found = new PairIndex();
    const host = new Host();
    for (let i: uint32 = 0; i < selected.facts.bodies.count; i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const body = selected.body(i, host);
        for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
            const binding = rowAt(body.bindings, j);
            const declaration = binding.declaration;
            if (!binding.storage.directCallOnly || declaration === null) {
                continue;
            }
            const row: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(declaration).kind;
            if (!is<Declare<Use>>(row)) {
                continue;
            }
            const initial: borrow<Use | null> = row.initial;
            if (initial === null) {
                continue;
            }
            const value: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(initial.expression).kind;
            const target = is<FunctionValue<Use>>(value) ? value.functionId : null;
            if (is<Id<ClosureKey>>(target)) {
                found.insert(target.position, 0, 1);
            }
        }
    }
    return move(found);
}

export class Environments {
    variants: PairIndex;
    transfers: PairIndex;
    private mutable: Uint32Vector;
    private changers: PairIndex;
    private borrowed: Uint32Vector;
    private tokens: Uint32Vector;
    // Arrows of jobs that a thread of its own invokes, and the bodies that need a caller at the call or at the end.
    private independents: Uint32Vector;
    private demanding: Uint32Vector;
    private scopes: PairIndex;
    views: PairIndex;

    // Each direct upcast adds a supertrait. A concrete supplier must also
    // implement the parents inherited through intervening contracts.
    private inherit(this: mut<Environments>): void {
        for (let i: uint32 = 0; i < this.views.count(); i += 1) {
            const parent = this.views.leftAt(i);
            const child = this.views.rightAt(i);
            for (let j: uint32 = 0; j < this.views.count(); j += 1) {
                if (this.views.leftAt(j) !== child) {
                    continue;
                }
                const source = this.views.rightAt(j);
                this.views.insert(parent, source, 0);
            }
        }
    }

    constructor(program: Program, selected: Selection, loans: Uint32Vector, storage: mut<Graph>) {
        this.tokens = zeros(program.types.count());
        this.independents = zeros(program.types.count());
        this.demanding = zeros(selected.facts.bodies.count);
        this.scopes = new PairIndex();
        this.views = new PairIndex();
        this.variants = new PairIndex();
        this.transfers = new PairIndex();
        this.changers = new PairIndex();
        this.mutable = zeros(program.types.count());
        this.borrowed = zeros(program.types.count());
        for (let i: uint32 = 0; i < selected.facts.bodies.count; i += 1) {
            if (selected.facts.index.body(i) && selected.facts.needsExecutor(i)) {
                this.demanding.replace(i, 1);
            }
        }
        const host = new Host();
        const direct = calledOnly(selected);
        // The arrows that own another function value, with the type of that value.
        let holders = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(selected.facts.demand); i += 1) {
            const key = rowAt(selected.facts.demand, i).subject;
            if (is<Id<DeliveryKey>>(key)) {
                const delivery = program.delivery(key);
                const type = delivery.seen;
                const source = delivery.concrete;
                if (!type.same(source) && program.types.kind(source).same(kindInterface)) {
                    this.views.insert(type.position, source.position, 1);
                }
                continue;
            }
            if (!is<Id<ClosureKey>>(key)) {
                continue;
            }
            const number = selected.facts.bodies.closure(key);
            if (!selected.facts.index.body(number)) {
                continue;
            }
            const body = selected.body(number, host);
            const captures: borrow<List<Input>> = selected.environment(key);
            if (rowCount(captures) === 0) {
                continue;
            }
            const type = program.closure(key).type;
            const stored = direct.lookup(key.position, 0) === null;
            this.variants.insert(type.position, key.position, stored ? 1 : 0);
            for (let j: uint32 = 0; j < rowCount(captures); j += 1) {
                const capture = rowAt(captures, j);
                if (capture.content.owned() && selected.facts.needsExecutorRelease(capture.type)) {
                    this.demanding.replace(number, 1);
                }
                const binding = body.binding(rowAt(body.signature.captures, j));
                if (binding.mutable || capture.content.mutable() || binding.storage.changedAfterCapture) {
                    this.changers.insert(key.position, 0, 1);
                    if (stored) {
                        this.mutable.replace(type.position, 1);
                    }
                }
                if (capture.content.owned() && program.types.kind(capture.type).same(kindCallable)) {
                    holders.insert(key.position, capture.type.position, 1);
                }
                if (stored) {
                    storage.connect(capture.type.position, type.position);
                }
                const plain =
                    capture.content.read() &&
                    program.types.kind(capture.type).same(kindCallable) &&
                    !functionStorage(program, selected, capture.type);
                if (
                    (!plain && pointer(program, capture.type, capture.content)) ||
                    (capture.content.read() && viewAddress(program, capture.type)) ||
                    loans.at(capture.type.position) !== 0
                ) {
                    this.scope(number, true);
                    if (stored) {
                        this.borrowed.replace(type.position, 1);
                    }
                }
            }
        }
        // A Rust enum containing a supplier must be able to carry its
        // references and to call it with the appropriate receiver.
        const dispatch: borrow<Dispatch> = selected.facts.dispatch;
        this.captureLoans(selected, storage, dispatch);
        let changed = true;
        while (changed) {
            changed = false;
            // A changing function is called through a changing loan, so the arrow that owns it changes its environment.
            for (let i: uint32 = 0; i < holders.count(); i += 1) {
                const key = holders.leftAt(i);
                if (this.mutable.at(holders.rightAt(i)) === 0 || this.changers.lookup(key, 0) !== null) {
                    continue;
                }
                this.changers.insert(key, 0, 1);
                if (direct.lookup(key, 0) === null) {
                    this.mutable.replace(program.closure(new Id<ClosureKey>(key)).type.position, 1);
                }
                changed = true;
            }
            for (let i: uint32 = 0; i < dispatch.callableCount(); i += 1) {
                const from = dispatch.supplierType(i).position;
                const to = dispatch.seenType(i).position;
                if (this.mutable.at(from) !== 0 && this.mutable.at(to) === 0) {
                    this.mutable.replace(to, 1);
                    changed = true;
                }
            }
        }
        // One interface value can also be seen as another interface without a delivery of its own.
        for (let i: uint32 = 0; i < dispatch.interfaceCount(); i += 1) {
            this.views.insert(dispatch.interfaceSeen(i).position, dispatch.interfaceSupplier(i).position, 1);
        }
        this.inherit();
    }

    // A callable supplier can introduce a lifetime through a converted
    // function held in an otherwise wholly owned environment.
    private captureLoans(this: mut<Environments>, selected: Selection, storage: mut<Graph>, dispatch: Dispatch): void {
        for (let i: uint32 = 0; i < dispatch.callableCount(); i += 1) {
            storage.connect(dispatch.supplierType(i).position, dispatch.seenType(i).position);
        }
        storage.spread(this.borrowed);
        for (let i: uint32 = 0; i < this.variants.count(); i += 1) {
            const key = new Id<ClosureKey>(this.variants.rightAt(i));
            const captures: borrow<List<Input>> = selected.environment(key);
            for (let j: uint32 = 0; j < rowCount(captures); j += 1) {
                if (this.borrows(rowAt(captures, j).type)) {
                    this.scope(selected.facts.bodies.closure(key), true);
                    break;
                }
            }
        }
    }

    // The checked program gives a job of such a thread its own launch where it
    // needs an executor. Every other value of the arrow keeps its caller.
    retainIndependent(this: mut<Environments>, type: TypeId): void {
        this.independents.replace(type.position, 1);
    }

    storageOnly(type: TypeId, id: ClosureId): boolean {
        return (
            this.transfers.lookup(id.position, 0) === null &&
            (this.variants.lookup(type.position, id.position) ?? 0) === 1
        );
    }

    mixed(type: TypeId): boolean {
        return this.independents.at(type.position) !== 0;
    }

    independent(type: TypeId, invocation: uint32): boolean {
        return this.mixed(type) && this.demanding.at(invocation) === 0;
    }

    scope(this: mut<Environments>, body: uint32, capture: boolean): void {
        this.scopes.insert(body, capture ? 1 : 0, 1);
    }
    lifetime(body: uint32, capture: boolean): boolean {
        return this.scopes.lookup(body, capture ? 1 : 0) !== null;
    }

    token(this: mut<Environments>, type: TypeId): void {
        this.tokens.replace(type.position, 1);
    }
    group(type: TypeId): boolean {
        return this.tokens.at(type.position) !== 0;
    }

    // Whether the closure itself changes what it holds. Another closure of the same type can do so
    // while this one only reads.
    mutates(closure: Id<ClosureKey>): boolean {
        return this.changers.lookup(closure.position, 0) !== null;
    }
    changes(type: TypeId): boolean {
        return this.mutable.at(type.position) !== 0;
    }
    borrows(type: TypeId): boolean {
        return this.borrowed.at(type.position) !== 0;
    }
}
