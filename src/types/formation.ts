import { TypeId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";

export type PrimitiveKind = "Void" | "Boolean";
export type TypeKind = PrimitiveKind | "Callable";

class TypeRow {
    readonly kind: TypeKind;
    readonly result: TypeId | null;

    constructor(kind: TypeKind, result: TypeId | null) {
        this.kind = kind;
        this.result = result;
    }
}

export class Types {
    private rows = new List<TypeRow>();

    count(): uint32 { return this.rows.count(); }
    kind(id: TypeId): TypeKind { return this.rows.at(id.index()).kind; }

    resultType(id: TypeId): TypeId {
        const result = this.rows.at(id.index()).result;
        if (result === null) throw new Error("Expected callable type");
        return result;
    }

    primitive(this: mut<Types>, kind: PrimitiveKind): TypeId {
        for (let position: uint32 = 0; position < this.count(); position += 1) {
            if (this.rows.at(position).kind === kind) return new TypeId(position);
        }
        const id = new TypeId(this.count());
        this.rows.append(new TypeRow(kind, null));
        return id;
    }

    callable(this: mut<Types>, result: TypeId): TypeId {
        if (this.kind(result) === "Callable") throw new Error("Expected a built-in result");
        for (let position: uint32 = 0; position < this.count(); position += 1) {
            const row = this.rows.at(position);
            if (row.result !== null && row.result.index() === result.index()) return new TypeId(position);
        }
        const id = new TypeId(this.count());
        this.rows.append(new TypeRow("Callable", result));
        return id;
    }
}
