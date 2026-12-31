import type { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { type List, appendRow, createList, rowAt, rowCount } from "@platform/list";
import type { Statement } from "../../tree/statement.js";
import type { Binding } from "../../tree/binding.js";
import { Id } from "@base/identity/id";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { mut, uint32 } from "@platform/core";

const none: uint32 = 0;

// One storage location may be filled on more than one path. Its
// declaration is independent of which path currently has a field.
class Reservation {
    readonly root: uint32;
    readonly field: uint32;
    readonly name: Id<Binding>;
    readonly holder: Id<Binding>;
    readonly declaration: Id<Statement>;

    constructor(root: uint32, field: uint32, name: Id<Binding>, holder: Id<Binding>, declaration: Id<Statement>) {
        this.root = root;
        this.field = field;
        this.name = name;
        this.holder = holder;
        this.declaration = declaration;
    }
}

// The fields that have left their holder in the open native blocks.
export class SeparatedFields {
    private roots: Uint32Vector;
    // The position of the field plus one. Zero stands for every field of a holder that was stored anew.
    private fields: Uint32Vector;
    private names: Uint32Vector;
    private blocks: Uint32Vector;
    private homes: PairIndex;
    private slots: List<Reservation>;
    private waiting: Uint32Vector;
    private choices: Uint32Vector;

    constructor() {
        this.roots = new Uint32Vector(0xffff_ffff);
        this.fields = new Uint32Vector(0xffff_ffff);
        this.names = new Uint32Vector(0xffff_ffff);
        this.blocks = new Uint32Vector(0xffff_ffff);
        this.homes = new PairIndex();
        this.slots = createList<Reservation>();
        this.waiting = new Uint32Vector(0xffff_ffff);
        this.choices = new Uint32Vector(0xffff_ffff);
    }

    open(this: mut<SeparatedFields>): void {
        this.blocks.append(this.roots.count());
    }

    // A name can leave its native block only if the storage belongs
    // to an enclosing holder and no whole store has hidden the field.
    close(this: mut<SeparatedFields>): void {
        const start = this.blocks.pop();
        const first = this.waiting.count();
        const depth = this.blocks.count();
        for (let i: uint32 = 0; i < rowCount(this.slots); i += 1) {
            const slot = rowAt(this.slots, i);
            const home = this.homes.lookup(slot.holder.position, 0);
            if (home === null || home > depth) {
                continue;
            }
            for (let j = this.roots.count(); j > start; j -= 1) {
                if (this.roots.at(j - 1) !== slot.root) {
                    continue;
                }
                const field = this.fields.at(j - 1);
                if (field === none) {
                    break;
                }
                if (field === slot.field + 1 && this.names.at(j - 1) === slot.name.position) {
                    this.waiting.append(i);
                    break;
                }
            }
        }
        this.roots.truncate(start);
        this.fields.truncate(start);
        this.names.truncate(start);
        const count = this.choices.count();
        if (count === 0 || this.choices.at(count - 1) !== depth) {
            this.publish(first);
        }
    }

    storage(this: mut<SeparatedFields>, holder: Id<Binding>): void {
        this.homes.insert(holder.position, 0, this.blocks.count());
    }

    enclosing(holder: Id<Binding>): boolean {
        const depth = this.homes.lookup(holder.position, 0);
        return depth !== null && depth < this.blocks.count();
    }

    shared(root: uint32): boolean {
        for (let i: uint32 = 0; i < rowCount(this.slots); i += 1) {
            const slot = rowAt(this.slots, i);
            if (slot.root === root) {
                const visible = this.find(root, slot.field);
                if (visible !== null && visible.same(slot.name)) {
                    return true;
                }
            }
        }
        return false;
    }

    reserved(root: uint32, field: uint32): Id<Binding> | null {
        for (let i: uint32 = 0; i < rowCount(this.slots); i += 1) {
            const slot = rowAt(this.slots, i);
            if (slot.root === root && slot.field === field) {
                return slot.name;
            }
        }
        return null;
    }

    reserve(
        this: mut<SeparatedFields>,
        root: uint32,
        field: uint32,
        name: Id<Binding>,
        holder: Id<Binding>,
        declaration: Id<Statement>,
    ): boolean {
        if (!this.enclosing(holder)) {
            return false;
        }
        appendRow(this.slots, new Reservation(root, field, name, holder, declaration));
        return true;
    }

    declarations(holder: Id<Binding>, block: mut<IdList<Statement>>): void {
        for (let i: uint32 = 0; i < rowCount(this.slots); i += 1) {
            const slot = rowAt(this.slots, i);
            if (slot.holder.same(holder)) {
                block.append(slot.declaration);
            }
        }
    }

    divide(this: mut<SeparatedFields>): void {
        this.choices.append(this.waiting.count());
        this.choices.append(this.blocks.count());
    }

    join(this: mut<SeparatedFields>): void {
        this.choices.pop();
        const first = this.choices.pop();
        this.publish(first);
    }

    private publish(this: mut<SeparatedFields>, start: uint32): void {
        while (this.waiting.count() > start) {
            const at = this.waiting.pop();
            const slot = rowAt(this.slots, at);
            const root = slot.root;
            const field = slot.field;
            const name = slot.name;
            if (this.find(root, field) === null) {
                this.add(root, field, name);
            }
        }
    }

    add(this: mut<SeparatedFields>, root: uint32, field: uint32, name: Id<Binding>): void {
        this.roots.append(root);
        this.fields.append(field + 1);
        this.names.append(name.position);
    }

    hide(this: mut<SeparatedFields>, root: uint32): void {
        if (this.any(root)) {
            this.roots.append(root);
            this.fields.append(none);
            this.names.append(none);
        }
    }

    find(root: uint32, field: uint32): Id<Binding> | null {
        for (let i = this.roots.count(); i > 0; i -= 1) {
            if (this.roots.at(i - 1) !== root) {
                continue;
            }
            const found = this.fields.at(i - 1);
            if (found === none) {
                return null;
            }
            if (found === field + 1) {
                return new Id<Binding>(this.names.at(i - 1));
            }
        }
        return null;
    }

    any(root: uint32): boolean {
        for (let i = this.roots.count(); i > 0; i -= 1) {
            if (this.roots.at(i - 1) === root) {
                return this.fields.at(i - 1) !== none;
            }
        }
        return false;
    }
}
