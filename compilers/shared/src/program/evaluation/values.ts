import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import {
    AggregateConstant,
    ChangedElement,
    type Constant,
    type ConstantId,
    FilledConstant,
} from "../../core/storage/constant.js";
import type { Cleanup, Field } from "../../core/storage/layout.js";
import type { Run, ProgramPool } from "../../core/storage/run.js";
import type { ConstantRows } from "../../evaluate/state/source.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { ConstantHeader } from "../../signatures/types/publication.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { ModuleConstant } from "../rows/boundary.js";
import { definition } from "../types/declarations.js";
import type { PrivateGroup } from "./private.js";
import type { ProgramRows } from "../rows/program.js";

// The machine has stopped. The result writer can now append without a live view into the rows.
export class Writer implements ConstantRows {
    private rows: mut<ProgramRows, rows>;
    private readonly table: borrow<Types, types>;

    constructor(rows: mut<ProgramRows>, types: Types) {
        this.rows = rows;
        this.table = types;
    }

    types(): borrow<Types> {
        return this.table;
    }
    fieldsOf(type: TypeId): Run<Field, ProgramPool> | null {
        return this.rows.fieldsOf(type);
    }
    shared(type: TypeId): boolean {
        return this.rows.shared(type);
    }
    cleanup(type: TypeId): Cleanup | null {
        return this.rows.cleanup(type);
    }
    field(run: Run<Field, ProgramPool>, position: uint32): Field {
        return this.rows.fields.at(this.rows.pool.at(run, position));
    }

    addConstant(this: mut<Writer>, row: Constant): ConstantId {
        return this.rows.constants.add(row);
    }
    addChange(this: mut<Writer>, row: ChangedElement): Id<ChangedElement> {
        return this.rows.changes.add(row);
    }
    components(this: mut<Writer>, ids: IdList<Constant>): Run<Constant, ProgramPool> {
        return this.rows.pool.run(ids);
    }
    changes(this: mut<Writer>, ids: IdList<ChangedElement>): Run<ChangedElement, ProgramPool> {
        return this.rows.pool.run(ids);
    }
}

// Results form a contiguous suffix. Each child was written before its parent.
export class Values {
    private readonly first: uint32;
    // What comes later belongs to a file that is not in the program.
    private end: uint32 | null;
    ready: PairIndex;
    private hidden: PairIndex;
    private published: PairIndex;

    constructor(first: uint32) {
        this.first = first;
        this.end = null;
        this.ready = new PairIndex();
        this.hidden = new PairIndex();
        this.published = new PairIndex();
    }

    value(position: uint32): ConstantId {
        const id = this.ready.lookup(position, 0);
        if (id === null) {
            throw new Error("Missing private answer");
        }
        return new Id<Constant>(id);
    }

    close(this: mut<Values>, end: uint32): void {
        this.end = end;
    }

    hide(this: mut<Values>, first: uint32, end: uint32): void {
        this.hidden.insert(first, 0, end);
    }

    relocate(id: ConstantId): ConstantId {
        const position = this.published.lookup(id.position, 0);
        if (position === null) {
            throw new Error("Private value in a published one");
        }
        return new Id<Constant>(position);
    }

    private copy(row: Constant, source: ProgramRows, target: mut<ProgramRows>): Constant {
        if (is<AggregateConstant>(row)) {
            let children = new IdList<Constant>();
            for (let i: uint32 = 0; i < row.components.count; i += 1) {
                children.append(this.relocate(source.pool.at(row.components, i)));
            }
            return new AggregateConstant(row.type, target.pool.run(children));
        }
        if (is<FilledConstant>(row)) {
            let changes = new IdList<ChangedElement>();
            for (let i: uint32 = 0; i < row.changes.count; i += 1) {
                const part = source.changes.at(source.pool.at(row.changes, i));
                changes.append(target.changes.add(new ChangedElement(part.position, this.relocate(part.value))));
            }
            return new FilledConstant(row.type, target.pool.run(changes));
        }
        return row;
    }

    publish(
        this: mut<Values>,
        bindings: Bindings,
        headers: Headers,
        requests: PrivateGroup,
        source: ProgramRows,
        target: mut<ProgramRows>,
    ): void {
        if (target.constants.count() !== 0) {
            throw new Error("Expected module values before executable operands");
        }
        const limit = this.end ?? source.constants.count();
        for (let i = this.first; i < limit; i += 1) {
            const end = this.hidden.lookup(i, 0);
            if (end !== null) {
                i = end - 1;
                continue;
            }
            this.published.insert(i, 0, target.constants.count());
            const row = source.constants.at(new Id<Constant>(i));
            const result = this.copy(row, source, target);
            target.constants.add(result);
        }
        for (let i: uint32 = 0; i < requests.count(); i += 1) {
            const id = requests.at(i);
            if (bindings.isPattern(id) || bindings.syntax().outlined(bindings.definition(id))) {
                continue;
            }
            const header = headers.at(id);
            const position = this.ready.lookup(i, 0);
            if (!is<ConstantHeader>(header) || position === null) {
                throw new Error("Missing constant result");
            }
            const value = this.relocate(new Id<Constant>(position));
            target.moduleConstants.append(
                new ModuleConstant(definition(bindings, id), bindings.parent(id), header.type, value),
            );
        }
    }
}
