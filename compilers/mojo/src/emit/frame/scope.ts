// The parameters that stand around what is written. A body names a parameter of the source, and the scope says which one of
// Mojo it is: Self.K inside a struct and K in a function.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Type, TypeParameter } from "../../tree/type.js";
import type { TypeId } from "@types/rows/type-rows";

export class ScopeRow implements ImplicitlyCopyable {
    readonly source: TypeId;
    // K, Self.K, or what an application gives for it while the type of one of its fields is written.
    readonly value: Id<Type>;
    // Null for what an application gives.
    readonly parameter: Id<TypeParameter> | null;

    constructor(source: TypeId, value: Id<Type>, parameter: Id<TypeParameter> | null) {
        this.source = source;
        this.value = value;
        this.parameter = parameter;
    }
}

export class Scope {
    private rows: List<ScopeRow>;

    constructor() {
        this.rows = createList<ScopeRow>();
    }

    add(this: mut<Scope>, row: ScopeRow): void {
        appendRow(this.rows, row);
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    at(position: uint32): ScopeRow {
        return rowAt(this.rows, position);
    }

    // The innermost one comes first. Null for a type that is no parameter here.
    find(source: TypeId): ScopeRow | null {
        for (let i = this.count(); i > 0; i -= 1) {
            const row = this.at(i - 1);
            if (row.source.same(source)) {
                return row;
            }
        }
        return null;
    }

    // Leaves the parameters of a method, and keeps those of the struct around it.
    close(this: mut<Scope>, count: uint32): void {
        let kept = createList<ScopeRow>();
        for (let i: uint32 = 0; i < count; i += 1) {
            appendRow(kept, this.at(i));
        }
        this.rows = kept;
    }

    // What a head lists from a position on.
    parameters(first: uint32): IdList<TypeParameter> {
        let result = new IdList<TypeParameter>();
        for (let i = first; i < this.count(); i += 1) {
            const parameter = this.at(i).parameter;
            if (parameter !== null) {
                result.append(parameter);
            }
        }
        return result;
    }
}
