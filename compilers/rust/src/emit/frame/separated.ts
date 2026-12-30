import type { Binding } from "../../tree/binding.js";
import { Id } from "@base/identity/id";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { mut, uint32 } from "@platform/core";

const none: uint32 = 0;

// The fields that have left their holder in the open native blocks.
export class SeparatedFields {
    private readonly roots: Uint32Vector;
    // The position of the field plus one. Zero stands for every field of a holder that was stored anew.
    private readonly fields: Uint32Vector;
    private readonly names: Uint32Vector;
    private readonly blocks: Uint32Vector;

    constructor() {
        this.roots = new Uint32Vector(0xffff_ffff);
        this.fields = new Uint32Vector(0xffff_ffff);
        this.names = new Uint32Vector(0xffff_ffff);
        this.blocks = new Uint32Vector(0xffff_ffff);
    }

    open(this: mut<SeparatedFields>): void {
        this.blocks.append(this.roots.count());
    }

    // A name does not outlive its native block.
    close(this: mut<SeparatedFields>): void {
        const start = this.blocks.pop();
        this.roots.truncate(start);
        this.fields.truncate(start);
        this.names.truncate(start);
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
