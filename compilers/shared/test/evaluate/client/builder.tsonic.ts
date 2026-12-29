import { BodyStamps } from "../../../src/core/bodies/structure.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { ChangedElement, type Constant } from "../../../src/core/storage/constant.js";
import type { InstanceKey } from "../../../src/core/storage/key.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { Place } from "../../../src/core/storage/place.js";
import { Slot } from "../../../src/core/storage/slot.js";
import { Module } from "../../../src/program/rows/boundary.js";
import { type CleanupPart, Field } from "../../../src/core/storage/layout.js";
import { ProgramRows } from "../../../src/program/rows/program.js";
import { Definition } from "../../../src/core/storage/signature.js";
import type { ModuleKey } from "../../../src/source/project.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { Types } from "../../../src/types/formation/formation.js";
import {
    mutablePassing,
    ownedPassing,
    ParameterList,
    type PassingMode,
    readPassing,
    type TypeId,
    type TypeRow,
} from "../../../src/types/rows/type-rows.js";
import { move, type mut, type uint32 } from "../../../src/platform/core.js";

// Writes a program from plain numbers. A list is gathered first and taken by the next row that needs it.
// A mode is 0 for a loan to read, 1 for a loan to change and 2 for a value.
export class Builder {
    stamps: BodyStamps;
    types: Types;
    rows: ProgramRows;
    typeList: IdList<TypeRow>;
    parameters: ParameterList;
    fields: IdList<Field>;
    parts: IdList<CleanupPart>;
    components: IdList<Constant>;
    changes: IdList<ChangedElement>;
    functions: IdList<InstanceKey>;
    declarations: uint32;
    // The module of what is added now.
    module: uint32;
    // Whether the next class has `@reference`.
    reference: boolean;

    constructor() {
        this.stamps = new BodyStamps();
        this.types = new Types();
        this.rows = new ProgramRows();
        this.typeList = new IdList<TypeRow>();
        this.parameters = new ParameterList();
        this.fields = new IdList<Field>();
        this.parts = new IdList<CleanupPart>();
        this.components = new IdList<Constant>();
        this.changes = new IdList<ChangedElement>();
        this.functions = new IdList<InstanceKey>();
        this.declarations = 0;
        this.module = 0;
        this.reference = false;
    }
}

export function passing(mode: uint32): PassingMode {
    if (mode === 0) {
        return readPassing;
    }
    return mode === 1 ? mutablePassing : ownedPassing;
}

export function typeAt(position: uint32): TypeId {
    return new Id<TypeRow>(position);
}
export function slotAt(position: uint32): Id<Slot> {
    return new Id<Slot>(position);
}
export function placeAt(position: uint32): Id<Place> {
    return new Id<Place>(position);
}
export function origin(): Origin {
    return new Origin(new Id<Node>(0), roleWritten);
}
export function definition(builder: Builder, name: string): Definition {
    return new Definition(origin(), new Id<ModuleKey>(builder.module), name);
}

// Whether the classes that follow have `@reference`.
export function byReference(builder: mut<Builder>, reference: boolean): void {
    builder.reference = reference;
}

// A program with one module.
export function createBuilder(): Builder {
    let builder = new Builder();
    builder.rows.modules.append(new Module("app", "main", "src/main.ts"));
    return move(builder);
}
