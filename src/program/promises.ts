import { Table } from "../base/table.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import { chargePublication } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { CallableHeader, ClassHeader, type Headers } from "../signatures/publication.js";
import type { Span } from "../source/span.js";
import { Constructor } from "../syntax/declaration.js";
import { PassingMode, type TypeId } from "../types/type-rows.js";
import { OriginPromise } from "../verify/evidence.js";
import { Loans } from "./loans.js";

// A constructor has a void source return and an owned class result in core.
class Contract implements ImplicitlyCopyable {
    readonly signature: TypeId;
    readonly receiver: TypeId | null;
    readonly output: TypeId;

    constructor(bindings: Bindings, headers: Headers, id: DeclarationId, header: CallableHeader) {
        const constructor = is<Constructor>(bindings.syntax().production(bindings.definition(id)));
        let owner: TypeId | null = null;
        if (constructor || header.receiver !== null) {
            const parent = bindings.parent(id);
            const entry = parent === null ? null : headers.at(parent);
            if (!is<ClassHeader>(entry)) throw new Error("Missing class of callable");
            owner = entry.type;
        }
        this.signature = header.signature;
        this.receiver = header.receiver === null ? null : owner;
        this.output = constructor && owner !== null ? owner : headers.types().resultType(header.signature);
    }

    input(headers: Headers, parameter: uint32 | null): TypeId {
        if (parameter !== null) return headers.types().parameterType(this.signature, parameter);
        const receiver = this.receiver;
        if (receiver === null) throw new Error("Missing receiver of an origin");
        return receiver;
    }

    project(headers: Headers, loans: Loans, site: Span, reports: mut<Reports>): List<OriginPromise> | null {
        const binding = headers.types().resultBinding(this.signature);
        let rows = createList<OriginPromise>();
        for (let i: uint32 = 0; i < binding.count(); i += 1) {
            const origin = binding.at(i);
            if (!reports.admitWork(chargePublication, origin.fieldCount() + 1, site)) return null;
            const result = binding.access.value() ? loans.at(this.output).result(binding, i) : null;
            const access = new PassingMode(origin.access);
            const parameter = origin.parameter;
            const input: uint32 = parameter === null ? 0 : this.receiver === null ? parameter : parameter + 1;
            if (!origin.carried) {
                appendRow(rows, new OriginPromise(result, input, null, access));
                continue;
            }
            const type = this.input(headers, parameter);
            const count = loans.count(type);
            if (!reports.admitWork(chargePublication, count, site)) return null;
            for (let j: uint32 = 0; j < count; j += 1) {
                if (!reports.admitWork(chargePublication, origin.inputDepth ?? 0, site)) return null;
                if (loans.at(type).selects(j, binding, i)) appendRow(rows, new OriginPromise(result, input, j, access));
            }
        }
        return move(rows);
    }
}

export class Promises {
    loans: Loans;
    private rows: Table<InstanceKey, List<OriginPromise>>;

    constructor() {
        this.loans = new Loans();
        this.rows = new Table<InstanceKey, List<OriginPromise>>();
    }

    declare(this: mut<Promises>, bindings: Bindings, headers: Headers, id: DeclarationId, reports: mut<Reports>): boolean {
        const header = headers.at(id);
        if (!is<CallableHeader>(header)) throw new Error("Missing declaration for instance");
        const binding = headers.types().resultBinding(header.signature);
        if (binding.count() === 0) {
            this.rows.append(createList<OriginPromise>());
            return true;
        }
        const site = bindings.syntax().span(bindings.nameNode(id));
        const contract = new Contract(bindings, headers, id, header);
        if (binding.access.value() && !this.loans.include(bindings, headers, contract.output, site, reports)) return false;
        for (let i: uint32 = 0; i < binding.count(); i += 1) {
            const item = binding.at(i);
            if (!item.carried) continue;
            const input = contract.input(headers, item.parameter);
            if (!this.loans.include(bindings, headers, input, site, reports)) return false;
        }
        const selected = contract.project(headers, this.loans, site, reports);
        if (selected === null) return false;
        this.rows.append(move(selected));
        return true;
    }

    count(id: InstanceId): uint32 { return rowCount(this.rows.at(id)); }
    at(id: InstanceId, position: uint32): OriginPromise { return rowAt(this.rows.at(id), position); }
}
