import type { Bounds } from "../typing/bounds.js";
import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, move, type mut, type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { Demand } from "./demand.js";
import { check, generic, type Source, written } from "./translation.js";


// A helper can enter a template, one or more private requests, and the executable.
export class Sources {
    private positions: PairIndex;
    private checked: Arena<Source>;
    private marked: IdList<Declaration>;
    saving: boolean;
    applied: boolean;

    constructor() {
        this.positions = new PairIndex();
        this.checked = new Arena<Source>();
        this.marked = new IdList<Declaration>();
        this.saving = false;
        this.applied = false;
    }

    // The functions whose requests run with the program. If a generic function has some, every call can lead to one.
    select(this: mut<Sources>, bindings: Bindings, headers: Headers): void {
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!bindings.hasRequests(id) || !written(bindings, headers, id) || !generic(bindings, headers, id)) continue;
            this.applied = true;
            break;
        }
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!this.applied && !bindings.hasRequests(id)) continue;
            if (written(bindings, headers, id) && !generic(bindings, headers, id)) this.marked.append(id);
        }
    }

    has(id: DeclarationId): boolean { return this.positions.lookup(id.position, 0) !== null; }

    ensure(this: mut<Sources>, bindings: Bindings, headers: mut<Headers>, id: DeclarationId, reports: mut<Reports>): boolean {
        if (this.positions.lookup(id.position, 0) !== null) return true;
        const source = check(bindings, headers, id, reports);
        if (source === null) return false;
        this.positions.insert(id.position, 0, this.checked.add(move(source)).position);
        return true;
    }

    at(id: DeclarationId): borrow<Source, this> {
        const position = this.positions.lookup(id.position, 0);
        if (position === null) throw new Error("Missing source for a required operand");
        return this.checked.at(new Id<Source>(position));
    }

    bounds(check: Bounds, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.marked.count(); i += 1) {
            if (!check.check(this.at(this.marked.at(i)).rows(), reports)) return false;
        }
        return true;
    }

    selected(): IdList<Declaration> {
        let result = new IdList<Declaration>();
        for (let i: uint32 = 0; i < this.marked.count(); i += 1) result.append(this.marked.at(i));
        return move(result);
    }

    translate(this: mut<Sources>, headers: mut<Headers>, demand: mut<Demand>, id: DeclarationId,
        output: mut<Arena<Constant>>, reports: mut<Reports>): List<Body> | null {
        const prior = this.positions.lookup(id.position, 0);
        if (prior !== null) return this.checked.at(new Id<Source>(prior)).translate(headers, demand, output, reports);
        const source = check(demand.bindings, headers, id, reports);
        if (source === null) return null;
        const result = source.translate(headers, demand, output, reports);
        if (this.saving) this.positions.insert(id.position, 0, this.checked.add(move(source)).position);
        return move(result);
    }
}
