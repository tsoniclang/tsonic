import { PairIndex } from "../../../base/identity/pair-index.js";
import { ordinaryForm } from "../../../core/bodies/function.js";
import type { ActionId } from "../../../core/bodies/release.js";
import { neverFails } from "../../../core/bodies/verified.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { ExternalId, InstanceId } from "../../../core/storage/key.js";
import type { CallSignature } from "../../../core/storage/signature.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { UseSite } from "../../rows/demand.js";
import type { Program } from "../../rows/program.js";

// Part 24 §2. All coordinates belong to one immutable Program. Distinct
// delivery modes have distinct closed contracts.
class Provision {
    readonly source: InstanceId | null;
    repeated: boolean;

    constructor(source: InstanceId | null) {
        this.source = source;
        this.repeated = false;
    }
}

class Request {
    readonly contract: ExternalId;
    next: uint32 | null;
    last: uint32;

    constructor(contract: ExternalId, position: uint32) {
        this.contract = contract;
        this.next = null;
        this.last = position;
    }
}

class Requirement implements ImplicitlyCopyable {
    readonly reason: string;
    readonly subject: ActionId | TypeId | ExternalId | null;

    constructor(reason: string, subject: ActionId | TypeId | ExternalId | null) {
        this.reason = reason;
        this.subject = subject;
    }
}

export class ProviderUse implements ImplicitlyCopyable {
    readonly request: uint32;
    readonly contract: ExternalId;
    readonly source: InstanceId | null;
    readonly site: UseSite;
    readonly reason: string;
    readonly subject: ActionId | TypeId | ExternalId | null;

    constructor(request: uint32, contract: ExternalId, source: InstanceId | null, site: UseSite, need: Requirement) {
        this.request = request;
        this.contract = contract;
        this.source = source;
        this.site = site;
        this.reason = need.reason;
        this.subject = need.subject;
    }
}

function matches(program: Program, expected: CallSignature, actual: CallSignature): boolean {
    if (expected.receiver !== actual.receiver || expected.inputs.count !== actual.inputs.count) return false;
    if (!expected.result.same(actual.result) || !expected.content.same(actual.content)) return false;
    if (!expected.origins.same(actual.origins)) return false;
    for (let i: uint32 = 0; i < expected.inputs.count; i += 1) {
        const a = program.input(program.at(expected.inputs, i));
        const b = program.input(program.at(actual.inputs, i));
        if (!a.type.same(b.type) || !a.content.same(b.content)) return false;
    }
    return true;
}

function compatible(program: Program, contract: ExternalId, source: InstanceId | null): boolean {
    if (contract.position >= program.externals()) return false;
    const effects = program.external(contract).rules.effects;
    if (effects.unsupported !== null || effects.device !== null) return false;
    if (source === null) return true;
    if (source.position >= program.instances() || program.kernels.deviceOnly(source.position)) return false;
    const instance = program.instance(source);
    if (!instance.form.same(ordinaryForm)) return false;
    if (!instance.code.effect().same(neverFails) && !effects.mayFail) return false;
    return matches(program, program.external(contract).signature, instance.signature);
}

export class Providers {
    private choices: List<Provision>;
    private byContract: PairIndex;
    private requests: List<Request>;
    private byOperation: PairIndex;
    private byAction: PairIndex;
    private generated: PairIndex;

    constructor() {
        this.choices = createList<Provision>();
        this.byContract = new PairIndex();
        this.requests = createList<Request>();
        this.byOperation = new PairIndex();
        this.byAction = new PairIndex();
        this.generated = new PairIndex();
    }

    provide(this: mut<Providers>, contract: ExternalId, source: InstanceId | null): void {
        const earlier = this.byContract.insert(contract.position, 0, rowCount(this.choices));
        if (earlier === null) appendRow(this.choices, new Provision(source));
        else {
            let choice = editRow(this.choices, earlier);
            choice.repeated = true;
        }
    }

    operation(this: mut<Providers>, body: uint32, id: OperationId, contract: ExternalId): uint32 {
        const first = this.byOperation.insert(body, id.position, rowCount(this.requests));
        return this.require(first, contract);
    }

    action(this: mut<Providers>, body: uint32, id: ActionId, contract: ExternalId): uint32 {
        const first = this.byAction.insert(body, id.position, rowCount(this.requests));
        return this.require(first, contract);
    }

    storage(this: mut<Providers>, type: TypeId, ending: boolean, contract: ExternalId): uint32 {
        const first = this.generated.insert(type.position, ending ? 1 : 0, rowCount(this.requests));
        return this.require(first, contract);
    }

    adapter(this: mut<Providers>, external: ExternalId, contract: ExternalId): uint32 {
        const first = this.generated.insert(external.position, 2, rowCount(this.requests));
        return this.require(first, contract);
    }

    // Preserve registration order within a site even when sites alternate.
    private require(this: mut<Providers>, first: uint32 | null, contract: ExternalId): uint32 {
        const index = rowCount(this.requests);
        if (first !== null) {
            const last = rowAt(this.requests, first).last;
            let tail = editRow(this.requests, last);
            tail.next = index;
            let head = editRow(this.requests, first);
            head.last = index;
        }
        appendRow(this.requests, new Request(contract, index));
        return index;
    }

    atOperation(body: uint32, id: OperationId): uint32 | null { return this.byOperation.lookup(body, id.position); }
    atAction(body: uint32, id: ActionId): uint32 | null { return this.byAction.lookup(body, id.position); }
    atType(type: TypeId, ending: boolean): uint32 | null { return this.generated.lookup(type.position, ending ? 1 : 0); }
    atAdapter(external: ExternalId): uint32 | null { return this.generated.lookup(external.position, 2); }
    next(index: uint32): uint32 | null { return rowAt(this.requests, index).next; }

    use(index: uint32, site: UseSite, reason: string, subject: ActionId | TypeId | ExternalId | null): ProviderUse {
        const contract = rowAt(this.requests, index).contract;
        const choice = this.byContract.lookup(contract.position, 0);
        const source = choice === null ? null : rowAt(this.choices, choice).source;
        return new ProviderUse(index, contract, source, site, new Requirement(reason, subject));
    }

    problem(program: Program, use: ProviderUse): string | null {
        const choice = this.byContract.lookup(use.contract.position, 0);
        if (choice === null) return "Missing";
        if (rowAt(this.choices, choice).repeated) return "Ambiguous";
        if (!compatible(program, use.contract, use.source)) return "Incompatible";
        return null;
    }
}

export class ProviderPlan {
    private positions: PairIndex;
    private uses: List<ProviderUse>;

    constructor() {
        this.positions = new PairIndex();
        this.uses = createList<ProviderUse>();
    }

    record(this: mut<ProviderPlan>, use: ProviderUse): uint32 {
        const position = rowCount(this.uses);
        this.positions.insert(use.request, 0, position);
        appendRow(this.uses, use);
        return position;
    }

    count(): uint32 { return rowCount(this.uses); }
    at(index: uint32): ProviderUse { return rowAt(this.uses, index); }

    get(request: uint32): ProviderUse | null {
        const position = this.positions.lookup(request, 0);
        return position === null ? null : this.at(position);
    }
}
