import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import type { ExternalId, ExternalKey, InstanceId, InstanceKey } from "../../core/storage/key.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    type borrow,
    Error,
    move,
    type ImplicitlyCopyable,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { CallableHeader } from "../../signatures/types/publication.js";
import type { Span } from "../../source/span.js";
import { constructedType, generatedHeader } from "../projection/applications.js";
import { finishedSignature } from "../../types/relations/origin-projection.js";
import { PassingMode, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { OriginPromise } from "../../verify/state/evidence.js";
import type { Selected } from "../../typing/rows/targets.js";
import { Loans } from "./positions.js";

class Contract implements ImplicitlyCopyable {
    readonly signature: TypeId;
    readonly receiver: TypeId | null;
    readonly output: TypeId;

    constructor(signature: TypeId, receiver: TypeId | null, output: TypeId) {
        this.signature = signature;
        this.receiver = receiver;
        this.output = output;
    }

    input(headers: Headers, parameter: uint32 | null): TypeId {
        if (parameter !== null) {
            return headers.types().parameterType(this.signature, parameter);
        }
        const receiver = this.receiver;
        if (receiver === null) {
            throw new Error("Missing receiver of an origin");
        }
        return receiver;
    }

    project(headers: Headers, loans: Loans, site: Span, reports: mut<Reports>): List<OriginPromise> | null {
        const binding = headers.types().resultBinding(this.signature);
        let rows = createList<OriginPromise>();
        for (let i: uint32 = 0; i < binding.count(); i += 1) {
            const origin = binding.at(i);
            if (!reports.admitWork(chargePublication, origin.fieldCount() + 1, site)) {
                return null;
            }
            const value = binding.access.value();
            const result: uint32 = value ? loans.at(this.output).result(binding, i) : 0;
            // Only some instances have a loan there.
            const open = value && loans.at(this.output).open(result);
            const access = new PassingMode(origin.access);
            const parameter = origin.parameter;
            const input: uint32 = parameter === null ? 0 : this.receiver === null ? parameter : parameter + 1;
            if (!origin.carried) {
                appendRow(rows, new OriginPromise(result, input, null, access, !open));
                continue;
            }
            const type = this.input(headers, parameter);
            const count = loans.count(type);
            if (!reports.admitWork(chargePublication, count, site)) {
                return null;
            }
            for (let j: uint32 = 0; j < count; j += 1) {
                if (!reports.admitWork(chargePublication, origin.inputDepth ?? 0, site)) {
                    return null;
                }
                if (!loans.at(type).selects(j, binding, i)) {
                    continue;
                }
                const certain = !open || loans.at(type).leads(j, loans.at(this.output), result);
                appendRow(rows, new OriginPromise(result, input, j, access, certain));
            }
        }
        return move(rows);
    }
}

// A constructor has a void source return and an owned class result in core.
function contractOf(headers: Headers, target: Selected): Contract {
    const header = target.header;
    const owner = target.owner;
    if (header.receiver !== null && owner === null) {
        throw new Error("Missing receiver");
    }
    const receiver = header.receiver === null ? null : owner;
    const output = constructedType(target) ?? headers.types().resultType(header.signature);
    return new Contract(header.signature, receiver, output);
}

export class Promises {
    loans: Loans;
    private rows: Table<InstanceKey, List<OriginPromise>>;
    private externals: Table<ExternalKey, List<OriginPromise>>;
    // The same for each function type.
    private callables: List<List<OriginPromise>>;
    private signatures: IdList<TypeRow>;
    private positions: PairIndex;
    private methods: PairIndex;
    // The same for each position of an interface.
    private slots: PairIndex;

    constructor() {
        this.loans = new Loans();
        this.rows = new Table<InstanceKey, List<OriginPromise>>();
        this.externals = new Table<ExternalKey, List<OriginPromise>>();
        this.callables = createList<List<OriginPromise>>();
        this.signatures = new IdList<TypeRow>();
        this.positions = new PairIndex();
        this.methods = new PairIndex();
        this.slots = new PairIndex();
    }

    private project(
        this: mut<Promises>,
        bindings: Bindings,
        headers: Headers,
        contract: Contract,
        site: Span,
        reports: mut<Reports>,
    ): List<OriginPromise> | null {
        const binding = headers.types().resultBinding(contract.signature);
        if (binding.count() === 0) {
            return createList<OriginPromise>();
        }
        if (binding.access.value() && !this.loans.include(bindings, headers, contract.output, site, reports)) {
            return null;
        }
        for (let i: uint32 = 0; i < binding.count(); i += 1) {
            const item = binding.at(i);
            if (!item.carried) {
                continue;
            }
            const input = contract.input(headers, item.parameter);
            if (!this.loans.include(bindings, headers, input, site, reports)) {
                return null;
            }
        }
        return contract.project(headers, this.loans, site, reports);
    }

    private keep(this: mut<Promises>, signature: TypeId, promises: owned<List<OriginPromise>>): uint32 {
        const position = rowCount(this.callables);
        appendRow(this.callables, move(promises));
        this.signatures.append(signature);
        return position;
    }

    // A private calculation has no caller.
    fragment(this: mut<Promises>, headers: mut<Headers>, result: TypeId): CallableHeader {
        this.rows.append(createList<OriginPromise>());
        return generatedHeader(headers, result, null);
    }

    // A structural copy carries the loans of its argument.
    copy(
        this: mut<Promises>,
        bindings: Bindings,
        headers: mut<Headers>,
        result: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): CallableHeader | null {
        if (!this.loans.include(bindings, headers, result, site, reports)) {
            return null;
        }
        let binding = headers.types().ownedBinding();
        if (this.loans.count(result) !== 0) {
            const origins = this.loans.at(result).copyBinding(reports, site);
            if (origins === null) {
                return null;
            }
            binding = headers.editTypes().internBinding(move(origins));
        }
        const header = generatedHeader(headers, result, binding);
        const contract = new Contract(header.signature, null, result);
        const selected = contract.project(headers, this.loans, site, reports);
        if (selected === null) {
            return null;
        }
        this.rows.append(move(selected));
        return header;
    }

    declare(
        this: mut<Promises>,
        bindings: Bindings,
        headers: Headers,
        target: Selected,
        reports: mut<Reports>,
    ): boolean {
        const site = bindings.syntax().span(bindings.nameNode(target.declaration));
        const contract = contractOf(headers, target);
        const selected = this.project(bindings, headers, contract, site, reports);
        if (selected === null) {
            return false;
        }
        this.rows.append(move(selected));
        return true;
    }

    // The operations come in the order of their ids.
    external(
        this: mut<Promises>,
        bindings: Bindings,
        headers: Headers,
        target: Selected,
        reports: mut<Reports>,
    ): boolean {
        const site = bindings.syntax().span(bindings.nameNode(target.declaration));
        const contract = contractOf(headers, target);
        const selected = this.project(bindings, headers, contract, site, reports);
        if (selected === null) {
            return false;
        }
        this.externals.append(move(selected));
        return true;
    }

    // RequirementTarget retains the signature from typing. Number its
    // promises with the completed result, as for an indirect call.
    bound(
        this: mut<Promises>,
        bindings: Bindings,
        headers: Headers,
        target: Selected,
        signature: TypeId,
        reports: mut<Reports>,
    ): boolean {
        const receiver = target.owner;
        if (receiver === null) {
            throw new Error("A requirement needs a receiver");
        }
        if (this.methods.lookup(receiver.position, signature.position) !== null) {
            return true;
        }
        const site = bindings.syntax().span(bindings.nameNode(target.declaration));
        const selected = this.project(bindings, headers, contractOf(headers, target), site, reports);
        if (selected === null) {
            return false;
        }
        const row = this.keep(signature, move(selected));
        this.methods.insert(receiver.position, signature.position, row);
        return true;
    }

    slot(
        this: mut<Promises>,
        bindings: Bindings,
        headers: Headers,
        target: Selected,
        position: uint32,
        reports: mut<Reports>,
    ): boolean {
        const receiver = target.owner;
        if (receiver === null) {
            throw new Error("A requirement needs a receiver");
        }
        const site = bindings.syntax().span(bindings.nameNode(target.declaration));
        const selected = this.project(bindings, headers, contractOf(headers, target), site, reports);
        if (selected === null) {
            return false;
        }
        const row = this.keep(target.header.signature, move(selected));
        this.slots.insert(receiver.position, position, row);
        return true;
    }

    signatureOfSlot(seen: TypeId, position: uint32): TypeId {
        const row = this.slots.lookup(seen.position, position);
        if (row === null) {
            throw new Error("Missing contract of an interface");
        }
        return this.signatures.at(row);
    }

    ofSlot(seen: TypeId, position: uint32): borrow<List<OriginPromise>, this> {
        const row = this.slots.lookup(seen.position, position);
        if (row === null) {
            throw new Error("Missing contract of an interface");
        }
        return rowAt(this.callables, row);
    }

    ofMethod(receiver: TypeId, signature: TypeId): borrow<List<OriginPromise>, this> {
        const position = this.methods.lookup(receiver.position, signature.position);
        if (position === null) {
            throw new Error("Missing receiver contract");
        }
        return rowAt(this.callables, position);
    }

    callable(
        this: mut<Promises>,
        bindings: Bindings,
        headers: mut<Headers>,
        type: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        const types = headers.types();
        // The arguments of an unknown function are asked for their loans.
        for (let i: uint32 = 0; i < types.parameterCount(type); i += 1) {
            if (!this.loans.include(bindings, headers, types.parameterType(type, i), site, reports)) {
                return false;
            }
        }
        const result = types.resultType(type);
        const signature = finishedSignature(headers.editTypes(), type, result, site, reports);
        if (signature === null) {
            return false;
        }
        const contract = new Contract(signature, null, result);
        const selected = this.project(bindings, headers, contract, site, reports);
        if (selected === null) {
            return false;
        }
        const row = this.keep(type, move(selected));
        this.positions.insert(type.position, 0, row);
        return true;
    }

    ofType(type: TypeId): borrow<List<OriginPromise>, this> {
        const position = this.positions.lookup(type.position, 0);
        if (position === null) {
            throw new Error("Missing function type");
        }
        return rowAt(this.callables, position);
    }

    of(id: InstanceId): borrow<List<OriginPromise>, this> {
        return this.rows.at(id);
    }
    ofExternal(id: ExternalId): borrow<List<OriginPromise>, this> {
        return this.externals.at(id);
    }
}
