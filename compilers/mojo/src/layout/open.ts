import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body, TemplateTypes } from "@core/bodies/body";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import { arm } from "@program/targets/families";
import type { Selection } from "@program/targets/publication/select";
import { kindAbsence, kindCallable, kindInterface, kindNominal, kindRecord, kindUnion } from "@types/domains/domains";
import { ClassType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";

// A closed application for each type with a parameter in it, found at the same place of a body or a field.
class Images {
    private forms: Uint32Vector;

    constructor(program: Program) {
        this.forms = zeros(program.types.count());
    }

    // One more than the closed application of the type at this position, or zero.
    at(position: uint32): uint32 {
        return this.forms.at(position);
    }

    add(this: mut<Images>, program: Program, source: TypeId | null, closed: TypeId): void {
        if (source === null || !program.types.open(source) || this.forms.at(source.position) !== 0) {
            return;
        }
        const kind = program.types.kind(source);
        if (is<Variable>(program.types.at(source).shape) || !kind.same(program.types.kind(closed))) {
            return;
        }
        if (kind.same(kindNominal) && !program.types.nominalOwner(source).same(program.types.nominalOwner(closed))) {
            return;
        }
        this.forms.replace(source.position, closed.position + 1);
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(source); i += 1) {
                const item = program.types.member(source, i);
                const actual = arm(program.types, closed, item);
                if (actual !== null) {
                    this.add(program, item, actual);
                }
            }
            return;
        }
        const count = program.types.argumentCount(source);
        for (let i: uint32 = 0; i < count && count === program.types.argumentCount(closed); i += 1) {
            const inner = program.types.argument(source, i);
            const actual = program.types.argument(closed, i);
            this.add(program, inner, actual);
        }
    }
}

// Which parameters of a class own storage in its objects. Id<T> has none, so its values have no end whatever T is.
class Stored {
    private marks: PairIndex;

    constructor() {
        this.marks = new PairIndex();
    }

    has(program: Program, owner: TypeId, position: uint32): boolean {
        const declaration = program.types.nominalOwner(owner);
        return this.marks.lookup(declaration.position, position) !== null;
    }

    fields(this: mut<Stored>, program: Program, type: TypeId): void {
        const layout = program.classLayout(type);
        const shape = program.types.at(type).shape;
        if (layout === null || !is<ClassType>(shape)) {
            return;
        }
        for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
            const field = program.field(program.at(layout.fields, i));
            const declared = field.declared;
            if (field.content.owned() && declared !== null) {
                this.owned(program, shape.declaration.position, declared);
            }
        }
    }

    private owned(this: mut<Stored>, program: Program, owner: uint32, type: TypeId): void {
        if (!program.types.open(type)) {
            return;
        }
        const shape = program.types.at(type).shape;
        if (is<Variable>(shape)) {
            this.marks.insert(owner, shape.position, 1);
            return;
        }
        const kind = program.types.kind(type);
        if (kind.same(kindCallable) || kind.same(kindInterface)) {
            return;
        }
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                const inner = program.types.member(type, i);
                this.owned(program, owner, inner);
            }
            return;
        }
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            const inner = program.types.argument(type, i);
            if (!kind.same(kindNominal) || this.has(program, type, i)) {
                this.owned(program, owner, inner);
            }
        }
    }

    count(): uint32 {
        return this.marks.count();
    }
}

// What the writers ask about the types of a written body, which have the parameters of its declaration.
export class OpenTypes {
    private readonly program: borrow<Program, program>;
    private readonly forms: Images;
    private readonly stored: Stored;

    constructor(program: Program, selection: Selection) {
        this.program = program;
        let images = new Images(program);
        let stored = new Stored();
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const layout = program.types.open(type) ? null : program.classLayout(type);
            for (let j: uint32 = 0; layout !== null && j < layout.fields.count; j += 1) {
                const field = program.field(program.at(layout.fields, j));
                images.add(program, field.declared, field.type);
            }
        }
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (selection.facts.index.body(i)) {
                collect(program, images, new Id<InstanceKey>(i));
            }
        }
        // A parameter can reach its storage through the field of another class, so repeat until nothing is new.
        let last: uint32 = 0xffff_ffff;
        while (stored.count() !== last) {
            last = stored.count();
            for (let i: uint32 = 0; i < program.types.count(); i += 1) {
                const type = new Id<TypeRow>(i);
                if (!program.types.open(type)) {
                    stored.fields(program, type);
                }
            }
        }
        this.forms = move(images);
        this.stored = move(stored);
    }

    // A closed application with the same declaration, fields and arms. The type itself if it is closed or a parameter.
    form(type: TypeId): TypeId {
        const position = this.forms.at(type.position);
        return position === 0 ? type : new Id<TypeRow>(position - 1);
    }

    variable(type: TypeId): boolean {
        return is<Variable>(this.program.types.at(type).shape);
    }

    // Whether a value of the type owns a value whose type is a parameter.
    owns(type: TypeId): boolean {
        const program: borrow<Program> = this.program;
        if (!program.types.open(type)) {
            return false;
        }
        if (this.variable(type)) {
            return true;
        }
        const kind = program.types.kind(type);
        if (kind.same(kindCallable) || kind.same(kindInterface) || kind.same(kindAbsence)) {
            return false;
        }
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                if (this.owns(program.types.member(type, i))) {
                    return true;
                }
            }
            return false;
        }
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            const held = !kind.same(kindNominal) || this.stored.has(program, type, i);
            if (held && this.owns(program.types.argument(type, i))) {
                return true;
            }
        }
        return false;
    }
}

function collect(program: Program, images: mut<Images>, id: Id<InstanceKey>): void {
    const body: borrow<Body> = program.instance(id).code.body;
    const open: borrow<TemplateTypes | null> = body.rows.template;
    if (open === null) {
        return;
    }
    const output = body.result;
    if (output !== null) {
        images.add(program, open.result, output.type);
    }
    for (let j: uint32 = 0; j < open.slots.count(); j += 1) {
        images.add(program, open.slots.at(j), body.slot(new Id<Slot>(j)).type);
    }
    const tree = body.structure();
    for (let j: uint32 = 0; j < open.expressions.count(); j += 1) {
        images.add(program, open.expressions.at(j), rowAt(tree.expressions, j).type);
    }
}
