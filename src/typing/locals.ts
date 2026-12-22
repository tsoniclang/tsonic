import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { LocalValue, type ParameterValue } from "../names/symbol.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { PassingMode, TypeId } from "../types/type-rows.js";

export class Local implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly name: string;
    readonly type: TypeId;
    readonly content: PassingMode;
    readonly mutable: boolean;

    constructor(site: NodeId, name: string, type: TypeId, content: PassingMode, mutable: boolean) {
        this.site = site;
        this.name = name;
        this.type = type;
        this.content = content;
        this.mutable = mutable;
    }
}

export type LocalId = Id<Local>;

// Parameters occupy the initial slots in signature order. All other uses name the declaring statement.
export class Locals {
    private declarations: PairIndex;
    private rows: Arena<Local>;
    private inputs: uint32;

    constructor() {
        this.declarations = new PairIndex();
        this.rows = new Arena<Local>();
        this.inputs = 0;
    }

    input(this: mut<Locals>, local: Local): LocalId {
        if (this.rows.count() !== this.inputs) throw new Error("Parameter after a local");
        this.inputs += 1;
        return this.rows.add(local);
    }

    declare(this: mut<Locals>, statement: NodeId, local: Local): LocalId {
        const id = this.rows.add(local);
        if (this.declarations.insert(statement.position, 0, id.position) !== null) {
            throw new Error("Duplicate local identity");
        }
        return id;
    }

    resolve(value: LocalValue | ParameterValue): LocalId | null {
        if (is<LocalValue>(value)) {
            const position = this.declarations.lookup(value.site.position, 0);
            return position === null ? null : new Id<Local>(position);
        }
        return value.slot < this.inputs ? new Id<Local>(value.slot) : null;
    }

    parameterCount(): uint32 { return this.inputs; }
    count(): uint32 { return this.rows.count(); }
    at(id: LocalId): Local { return this.rows.at(id); }
}
