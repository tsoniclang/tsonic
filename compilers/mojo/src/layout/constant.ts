import type { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { AggregateConstant, type ConstantId, FilledConstant, TextConstant } from "@core/storage/constant";
import type { ModuleConstantKey } from "@core/storage/key";
import { type ImplicitlyCopyable, is, type uint32 } from "@platform/core";
import { Cleanup } from "@core/storage/layout";
import type { Selection } from "@program/targets/publication/select";
import { attrAlign } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import { kindArray, kindUnion } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Boxes } from "./box.js";
import { ownStruct } from "./class.js";
import { plainType } from "./shape.js";
import { dispatched, tagged } from "./union.js";

// Where a constant is.
export const identityModule = "tsonic_constants";
export const identityName = "programkey";

class ConstantHome implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: ConstantHome): boolean {
        return this.label === other.label;
    }
}

export type { ConstantHome };

// Written where it is used.
export const homeInline = new ConstantHome("inline");
// A value of the module in static memory. It has only numbers inside.
export const homeStatic = new ConstantHome("static");
// In a block that the loop of the thread keeps.
export const homeKept = new ConstantHome("kept");

// Which values consist of bits, and which constants of them can stand in static memory.
export class Bits {
    private others: Uint32Vector;
    // A tagged union with a non-scalar arm has its own loan. Keep it out of static storage even inside another value.
    private tags: Uint32Vector;
    private texts: Uint32Vector;

    constructor(program: Program, selection: Selection, places: Graph, boxes: Boxes, definitions: Uint32Vector) {
        this.others = zeros(program.types.count());
        this.tags = zeros(program.types.count());
        for (let position: uint32 = 0; position < definitions.count(); position += 1) {
            if (definitions.at(position) === 0) {
                continue;
            }
            const type = new Id<TypeRow>(position);
            if (boxes.has(type) || !simple(program, type)) {
                this.others.replace(position, 1);
            }
            if (tagged(program, type) && !plainType(program, type)) {
                this.tags.replace(position, 1);
            }
        }
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            if (program.types.open(new Id<TypeRow>(i))) {
                this.others.replace(i, 1);
                this.tags.replace(i, 1);
            }
        }
        places.spread(this.others);
        places.spread(this.tags);
        this.texts = zeros(program.values());
        for (let position: uint32 = 0; position < program.constants(); position += 1) {
            const id = new Id<ModuleConstantKey>(position);
            const value = program.constant(id).value;
            if (!is<TextConstant>(program.value(value))) {
                continue;
            }
            if (!selection.constantLoanEscapes(id)) {
                continue;
            }
            this.texts.replace(value.position, 1);
        }
    }

    whole(type: TypeId): boolean {
        return this.others.at(type.position) === 0;
    }

    // Whether a constant can be copied into static memory.
    has(type: TypeId): boolean {
        return this.whole(type) && this.tags.at(type.position) === 0;
    }

    home(program: Program, id: ConstantId): ConstantHome {
        const row = program.value(id);
        if (is<TextConstant>(row) && this.texts.at(id.position) !== 0) {
            return homeKept;
        }
        if (is<AggregateConstant>(row)) {
            return this.has(row.type) ? homeStatic : homeKept;
        }
        if (is<FilledConstant>(row)) {
            return this.has(row.type) ? homeStatic : homeKept;
        }
        return homeInline;
    }
}

function simple(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    // Dispatch values carry an origin even when the current arm is absent.
    if (dispatched(kind)) {
        return false;
    }
    if (kind.same(kindUnion) || kind.same(kindArray) || plainType(program, type)) {
        return true;
    }
    if (!ownStruct(program, type)) {
        return false;
    }
    // A wider native alignment can put the arm in a block. It then needs a copy and an end.
    const row = program.classLayout(type);
    if (row !== null) {
        const request = program.attributes.find(row.origin, attrAlign);
        if (request !== null && program.attributes.alignment(request) > 8) {
            return false;
        }
    }
    const fields = program.fieldsOf(type);
    // A type that no value of the running program has.
    if (fields === null) {
        return false;
    }
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        if (!program.field(program.at(fields, position)).content.owned()) {
            return false;
        }
    }
    const cleanup = program.cleanup(type);
    return !is<Cleanup>(cleanup) || cleanup.hook === null;
}
