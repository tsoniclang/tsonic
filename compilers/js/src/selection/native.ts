import type { Selection } from "@program/targets/publication/select";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Field } from "@core/storage/layout";
import type { ProgramPool, Run } from "@core/storage/run";
import { type Library, libraryAsyncSequence, librarySequence, libraryTask } from "@names/declarations/standard";
import type { Program } from "@program/rows/program";
import type { Types } from "@types/formation/formation";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import {
    ArrayShape,
    FunctionShape,
    ListShape,
    ObjectShape,
    ResourceShape,
    replaceable,
    type Shape,
    type Shapes,
    SliceShape,
    UnionShape,
} from "../layout/model/shape.js";
import {
    type ConversionForm,
    convertAsyncSequence,
    convertFunction,
    convertList,
    convertNull,
    convertRecord,
    convertSame,
    convertSequence,
    convertSlice,
    convertTask,
    convertUnion,
    convertView,
    type Conversions,
} from "./conversion.js";

function packed(shape: Shape): boolean {
    if (is<ListShape>(shape)) {
        return shape.packed;
    }
    if (is<SliceShape>(shape)) {
        return shape.packed;
    }
    return is<ArrayShape>(shape) && shape.packed;
}

function sequential(library: Library): boolean {
    return library.same(librarySequence) || library.same(libraryAsyncSequence);
}

// The types that have another form on the side of a native file, and the conversion of each one. The type decides everything.
export class NativeValues {
    // By type: one if a value changes, and one if a task is in it, which only its owner can give away.
    private changing: Uint32Vector;
    private holding: Uint32Vector;
    // By type: the position of its conversion.
    private positions: Uint32Vector;

    constructor(program: Program, selection: Selection, shapes: Shapes, conversions: mut<Conversions>) {
        const count = program.types.count();
        let marks = zeros(count);
        let tasks = zeros(count);
        // From the type of a part to the types that have it. A function that gives a task has none in it.
        let around = new Graph(count);
        let holders = new Graph(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = new Id<TypeRow>(position);
            if (!shapes.closed(type)) {
                continue;
            }
            const shape = shapes.at(type);
            if (is<FunctionShape>(shape)) {
                connectFunction(program.types, type, around);
                if (selection.facts.needsExecutorValue(type) || selection.facts.needsExecutorRelease(type)) {
                    marks.replace(position, 1);
                }
            } else {
                connectParts(program, shapes, type, around, holders);
            }
            if (packed(shape) || (is<ArrayShape>(shape) && shape.half)) {
                marks.replace(position, 1);
            }
            if (!is<ResourceShape>(shape)) {
                continue;
            }
            if (shape.library.same(libraryTask)) {
                tasks.replace(position, 1);
            }
            if (shape.library.same(libraryTask) || shape.library.same(libraryAsyncSequence)) {
                marks.replace(position, 1);
            }
        }
        around.spread(marks);
        holders.spread(tasks);
        this.changing = move(marks);
        this.holding = move(tasks);
        this.positions = zeros(count);
        const same = unchanged(conversions);
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = new Id<TypeRow>(position);
            const found = this.changes(type) ? this.write(program, shapes, conversions, type) : same;
            this.positions.replace(position, found);
        }
    }

    changes(type: TypeId): boolean {
        return this.changing.at(type.position) !== 0;
    }
    holdsTask(type: TypeId): boolean {
        return this.holding.at(type.position) !== 0;
    }
    at(type: TypeId): uint32 {
        return this.positions.at(type.position);
    }

    // Adds the conversion of the type, and gives its position.
    private write(program: Program, shapes: Shapes, conversions: mut<Conversions>, type: TypeId): uint32 {
        // Only a type that changes has a shape in every case: `void` is the result of a function too.
        if (!this.changes(type)) {
            return unchanged(conversions);
        }
        const start = conversions.count();
        const shape = shapes.at(type);
        const types: borrow<Types> = program.types;
        if (packed(shape)) {
            conversions.open(convertView, 0);
        } else if (is<ObjectShape>(shape)) {
            conversions.open(convertRecord, 0);
        } else if (is<UnionShape>(shape)) {
            this.union(program, shapes, conversions, type, shape);
        } else if (is<FunctionShape>(shape)) {
            this.called(program, shapes, conversions, type);
        } else {
            conversions.open(containerOf(shape), 1);
            this.write(program, shapes, conversions, types.argument(type, 0));
        }
        conversions.close(start);
        return start;
    }

    private union(
        program: Program,
        shapes: Shapes,
        conversions: mut<Conversions>,
        type: TypeId,
        shape: UnionShape,
    ): void {
        const types: borrow<Types> = program.types;
        let changed: uint32 = 0;
        for (let position: uint32 = 0; position < shape.count; position += 1) {
            if (this.changes(types.alternative(type, position))) {
                changed += 1;
            }
        }
        if (shape.nullable) {
            conversions.open(convertNull, 1);
        }
        const several = !shape.nullable || shape.count !== 2;
        // The last part is that of the types that do not change.
        const start = several ? conversions.open(convertUnion, changed + 1) : null;
        for (let position: uint32 = 0; position < shape.count; position += 1) {
            const arm = types.alternative(type, position);
            if (this.changes(arm)) {
                this.write(program, shapes, conversions, arm);
            }
        }
        if (start === null) {
            return;
        }
        unchanged(conversions);
        conversions.close(start);
    }

    private called(program: Program, shapes: Shapes, conversions: mut<Conversions>, type: TypeId): void {
        const types: borrow<Types> = program.types;
        const count = types.parameterCount(type);
        conversions.open(convertFunction, count + 1);
        for (let position: uint32 = 0; position <= count; position += 1) {
            const last = position === count;
            const place = last
                ? replaceable(types, types.resultType(type), types.resultBinding(type).access)
                : replaceable(
                      types,
                      types.parameterType(type, position),
                      types.parameterAccess(type, position).local(),
                  );
            if (place) {
                unchanged(conversions);
            } else {
                this.write(
                    program,
                    shapes,
                    conversions,
                    last ? types.resultType(type) : types.parameterType(type, position),
                );
            }
        }
    }
}

function unchanged(conversions: mut<Conversions>): uint32 {
    const position = conversions.open(convertSame, 0);
    conversions.close(position);
    return position;
}

function containerOf(shape: Shape): ConversionForm {
    if (is<ListShape>(shape) || is<ArrayShape>(shape)) {
        return convertList;
    }
    if (is<SliceShape>(shape)) {
        return convertSlice;
    }
    if (!is<ResourceShape>(shape)) {
        throw new Error("A type without a conversion");
    }
    if (shape.library.same(libraryTask)) {
        return convertTask;
    }
    return shape.library.same(librarySequence) ? convertSequence : convertAsyncSequence;
}

// A place that the function gets or gives stays as it is.
function connectFunction(types: Types, type: TypeId, around: mut<Graph>): void {
    for (let position: uint32 = 0; position < types.parameterCount(type); position += 1) {
        const part = types.parameterType(type, position);
        if (!replaceable(types, part, types.parameterAccess(type, position).local())) {
            around.connect(part.position, type.position);
        }
    }
    const result = types.resultType(type);
    if (!replaceable(types, result, types.resultBinding(type).access)) {
        around.connect(result.position, type.position);
    }
}

function connect(part: TypeId, whole: TypeId, around: mut<Graph>, holders: mut<Graph>): void {
    around.connect(part.position, whole.position);
    holders.connect(part.position, whole.position);
}

function connectParts(program: Program, shapes: Shapes, type: TypeId, around: mut<Graph>, holders: mut<Graph>): void {
    const shape = shapes.at(type);
    if (is<ObjectShape>(shape)) {
        // An object of a class is passed on as it is.
        if (shape.form === null) {
            connectFields(program, shape.fields, type, around, holders);
        }
    } else if (is<UnionShape>(shape)) {
        // The number of a tag belongs to one program, so a native file only passes such a union on.
        for (let position: uint32 = 0; !shape.tagged && position < shape.count; position += 1) {
            connect(program.types.alternative(type, position), type, around, holders);
        }
    } else if (
        is<ListShape>(shape) ||
        is<SliceShape>(shape) ||
        is<ArrayShape>(shape) ||
        (is<ResourceShape>(shape) && sequential(shape.library))
    ) {
        connect(program.types.argument(type, 0), type, around, holders);
    }
}

function connectFields(
    program: Program,
    fields: Run<Field, ProgramPool>,
    type: TypeId,
    around: mut<Graph>,
    holders: mut<Graph>,
): void {
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        const field = program.field(program.at(fields, position));
        if (!replaceable(program.types, field.type, field.content.local())) {
            connect(field.type, type, around, holders);
        }
    }
}
