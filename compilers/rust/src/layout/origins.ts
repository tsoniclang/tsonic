import { aggregate, fieldLifetimes, insideCount } from "./lifetimes.js";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { IdList } from "@base/identity/list";
import type { Layout } from "./layout.js";
import type { StepId } from "@types/domains/steps";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { ResultBinding } from "@types/rows/origins";
import type { CallSignature } from "@core/storage/signature";
import { type borrow, type ImplicitlyCopyable, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { resultPassing } from "./loan.js";

export function originIndex(parameter: uint32 | null, receiver: boolean): uint32 {
    if (parameter === null) {
        return 0;
    }
    return receiver ? parameter + 1 : parameter;
}

export class LentNames implements ImplicitlyCopyable {
    readonly address: uint32;
    readonly first: uint32;
    readonly count: uint32;
    // One name for all of the content, or null if it has several.
    readonly content: uint32 | null;

    constructor(address: uint32, first: uint32, count: uint32, content: uint32 | null) {
        this.address = address;
        this.first = first;
        this.count = count;
        this.content = content;
    }

    bound(): boolean {
        return this.address !== 0 || this.content === null || this.content !== 0;
    }
}

// Parts of a signature that have one name. The first part of a set stands for it.
class Parts {
    private parents: Uint32Vector;

    constructor() {
        this.parents = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 {
        return this.parents.count();
    }

    // The address of a value and the lifetimes inside of it.
    add(this: mut<Parts>, content: uint32): uint32 {
        const first = this.parents.count();
        for (let i: uint32 = 0; i <= content; i += 1) {
            this.parents.append(first + i);
        }
        return first;
    }

    root(part: uint32): uint32 {
        let at = part;
        while (this.parents.at(at) !== at) {
            at = this.parents.at(at);
        }
        return at;
    }

    join(this: mut<Parts>, left: uint32, right: uint32): void {
        const a = this.root(left);
        const b = this.root(right);
        if (a < b) {
            this.parents.replace(b, a);
        } else if (b < a) {
            this.parents.replace(a, b);
        }
    }

    joinAll(this: mut<Parts>, part: uint32, first: uint32, count: uint32): void {
        for (let i: uint32 = 0; i < count; i += 1) {
            this.join(part, first + i);
        }
    }
}

// Where a loan stands: the part of its address, or null for a value, and the parts of what is inside.
class Place implements ImplicitlyCopyable {
    readonly address: uint32 | null;
    readonly first: uint32;
    readonly count: uint32;
    readonly type: TypeId;

    constructor(address: uint32 | null, first: uint32, count: uint32, type: TypeId) {
        this.address = address;
        this.first = first;
        this.count = count;
        this.type = type;
    }

    // One part for all that has a name here.
    whole(parts: mut<Parts>): uint32 | null {
        const address = this.address;
        if (this.count === 0) {
            return address;
        }
        parts.joinAll(this.first, this.first, this.count);
        if (address !== null) {
            parts.join(address, this.first);
        }
        return this.first;
    }
}

function fieldAt(program: Program, owner: TypeId, step: StepId): uint32 | null {
    const fields = program.fieldsOf(owner);
    for (let i: uint32 = 0; fields !== null && i < fields.count; i += 1) {
        if (program.field(program.at(fields, i)).step.same(step)) {
            return i;
        }
    }
    return null;
}

// The place of a field. A struct that does not take over names has one place for all of them.
function within(layout: Layout, owner: Place, step: StepId): Place | null {
    const program: borrow<Program> = layout.program;
    const position = fieldAt(program, owner.type, step);
    const fields = program.fieldsOf(owner.type);
    if (position === null || fields === null) {
        return null;
    }
    const type = aggregate(program, program.field(program.at(fields, position)).type);
    if (owner.count < 2) {
        return new Place(null, owner.first, owner.count, type);
    }
    const names = fieldLifetimes(program, layout, owner.type, position);
    const address = names.address === 0 ? null : owner.first + names.address - 1;
    return new Place(address, owner.first + names.first - 1, names.count, type);
}

// A result that is a reference names its content apart from its address, if Rust does not shorten what is inside.
function separateContent(layout: Layout, result: TypeId, binding: ResultBinding): boolean {
    return (
        !binding.access.value() &&
        layout.lifetime(result) &&
        layout.pointer(result, resultPassing(binding.access)) &&
        binding.count() !== 0 &&
        (binding.access.mutable() || layout.fixesLifetimes(result))
    );
}

// The name of each part. Names count in the order of the parts of the result, and a part that no result needs has none.
function lettersOf(parts: Parts, first: uint32, last: uint32): Uint32Vector {
    let letters = zeros(parts.count());
    let next: uint32 = 0;
    for (let part = first; part <= last; part += 1) {
        const root = parts.root(part);
        if (letters.at(root) === 0) {
            next += 1;
            letters.replace(root, next);
        }
    }
    for (let part: uint32 = 0; part < parts.count(); part += 1) {
        const letter = letters.at(parts.root(part));
        letters.replace(part, letter);
    }
    return move(letters);
}

// The place in the result that the row lends to.
function resultPlace(layout: Layout, result: Place, binding: ResultBinding, row: uint32): Place {
    let place = result;
    for (let i: uint32 = 0; i < binding.at(row).fieldCount(); i += 1) {
        const next = within(layout, place, binding.field(row, i));
        if (next === null) {
            return place;
        }
        place = next;
    }
    return place;
}

// The place in the input that a carried loan comes from. The end of the path in the result is the path in the input.
function carriedPlace(layout: Layout, input: Place, binding: ResultBinding, row: uint32): Place {
    const source = binding.at(row);
    const stored = source.stored;
    if (stored !== null) {
        return within(layout, input, stored) ?? input;
    }
    const width = source.fieldCount();
    const depth = source.inputDepth ?? 0;
    let place = input;
    for (let i = depth <= width ? width - depth : width; i < width; i += 1) {
        const next = within(layout, place, binding.field(row, i));
        if (next === null) {
            return place;
        }
        place = next;
    }
    return place;
}

// What goes over from one place to the other has one name.
function link(parts: mut<Parts>, target: Place, source: Place): void {
    const to = target.address;
    const from = source.address;
    if (to !== null && from !== null) {
        parts.join(to, from);
    }
    const alike = source.type.same(target.type) && source.count === target.count;
    if (alike && (to === null) === (from === null)) {
        for (let i: uint32 = 0; i < target.count; i += 1) {
            parts.join(target.first + i, source.first + i);
        }
        return;
    }
    const all = target.whole(parts);
    const given = source.whole(parts);
    if (all !== null && given !== null) {
        parts.join(all, given);
    }
}

export class Lending {
    private readonly starts: Uint32Vector;
    private readonly counts: Uint32Vector;
    // The name of each part.
    private letters: Uint32Vector;
    private declared: uint32;
    private readonly inside: uint32;

    constructor(layout: Layout, result: TypeId, binding: ResultBinding, inputs: IdList<TypeRow>, receiver: boolean) {
        const program: borrow<Program> = layout.program;
        const inside = insideCount(program, layout, result);
        const loan = !binding.access.value();
        const separate = separateContent(layout, result, binding);
        const target = new Place(loan ? 0 : null, 1, inside, aggregate(program, result));
        let parts = new Parts();
        let starts = new Uint32Vector(0xffff_ffff);
        let counts = new Uint32Vector(0xffff_ffff);
        parts.add(inside);
        for (let i: uint32 = 0; i < inputs.count(); i += 1) {
            const count = insideCount(program, layout, inputs.at(i));
            const start = parts.add(count);
            starts.append(start);
            counts.append(count);
        }
        if (loan && !separate) {
            parts.joinAll(0, 1, inside);
        }
        for (let row: uint32 = 0; row < binding.count(); row += 1) {
            const index = originIndex(binding.at(row).parameter, receiver);
            if (index >= inputs.count()) {
                continue;
            }
            const from = starts.at(index);
            const type = aggregate(program, inputs.at(index));
            if (binding.at(row).carried) {
                const input = new Place(null, from + 1, counts.at(index), type);
                link(parts, resultPlace(layout, target, binding, row), carriedPlace(layout, input, binding, row));
            } else {
                // Rust shortens what is inside of a reference for reading.
                const count: uint32 = binding.access.read() && !separate ? 0 : counts.at(index);
                link(parts, resultPlace(layout, target, binding, row), new Place(from, from + 1, count, type));
            }
        }
        const start: uint32 = loan || inside === 0 ? 0 : 1;
        let letters = lettersOf(parts, start, inside);
        let declared: uint32 = 0;
        for (let part: uint32 = 0; part <= inside; part += 1) {
            declared = letters.at(part) > declared ? letters.at(part) : declared;
        }
        this.declared = declared;
        this.letters = move(letters);
        this.starts = move(starts);
        this.counts = move(counts);
        this.inside = inside;
    }

    merge(this: mut<Lending>): void {
        for (let part: uint32 = 0; part < this.letters.count(); part += 1) {
            if (this.letters.at(part) !== 0) {
                this.letters.replace(part, 1);
            }
        }
        this.declared = 1;
    }

    count(): uint32 {
        return this.declared;
    }

    input(index: uint32): LentNames {
        return this.names(this.starts.at(index), this.counts.at(index));
    }

    result(): LentNames {
        return this.names(0, this.inside);
    }

    name(position: uint32): uint32 {
        return this.letters.at(position);
    }

    private names(start: uint32, count: uint32): LentNames {
        const address = this.letters.at(start);
        let content: uint32 | null = count === 0 ? 0 : this.letters.at(start + 1);
        for (let i: uint32 = 2; i <= count; i += 1) {
            if (content !== null && this.letters.at(start + i) !== content) {
                content = null;
            }
        }
        return new LentNames(address, start + 1, count, content);
    }
}

export function signatureLending(program: Program, layout: Layout, signature: CallSignature): Lending {
    let inputs = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        inputs.append(program.input(program.at(signature.inputs, i)).type);
    }
    const binding = program.types.binding(signature.origins);
    return new Lending(layout, signature.result, binding, inputs, signature.receiver);
}
