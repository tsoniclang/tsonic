import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { HeaderTasks } from "../signatures/headers.js";
import { ModuleConstant } from "../syntax/declaration.js";
import type { Source } from "./translation.js";

// The module constants of a project in declaration order, with their checked initializers.
export class Initializers {
    private declarations: IdList<Declaration>;
    private sources: Arena<Source>;
    private positions: PairIndex;
    private failed: PairIndex;

    constructor() {
        this.declarations = new IdList<Declaration>();
        this.sources = new Arena<Source>();
        this.positions = new PairIndex();
        this.failed = new PairIndex();
    }

    number(this: mut<Initializers>, bindings: Bindings, tasks: mut<HeaderTasks>): void {
        const syntax = bindings.syntax();
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!is<ModuleConstant>(syntax.production(bindings.definition(id)))) continue;
            tasks.number(id, this.count());
            this.declarations.append(id);
        }
    }

    count(): uint32 { return this.declarations.count(); }
    at(position: uint32): DeclarationId { return this.declarations.at(position); }

    has(id: DeclarationId): boolean { return this.positions.lookup(id.position, 0) !== null; }

    add(this: mut<Initializers>, id: DeclarationId, source: owned<Source>): void {
        this.positions.insert(id.position, 0, this.sources.add(move(source)).position);
    }

    source(id: DeclarationId): borrow<Source, this> {
        const position = this.positions.lookup(id.position, 0);
        if (position === null) throw new Error("Missing checked initializer");
        return this.sources.at(new Id<Source>(position));
    }

    refused(id: DeclarationId): boolean { return this.failed.lookup(id.position, 0) !== null; }
    fail(this: mut<Initializers>, id: DeclarationId): void { this.failed.insert(id.position, 0, 0); }

    // Everything that can have a value. The requests in it run, also if it has one already.
    ready(): IdList<Declaration> {
        let result = new IdList<Declaration>();
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const id = this.at(i);
            if (this.has(id) && !this.refused(id)) result.append(id);
        }
        return move(result);
    }
}
