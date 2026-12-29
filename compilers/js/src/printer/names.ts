import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Error, type mut, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import { type Binding } from "../tree/binding.js";
import { intrinsicRoot } from "../tree/intrinsic.js";
import type { Rows } from "../tree/rows.js";
import { bindingName } from "./words.js";

// Names of the bindings in the open scopes. A name is free again when its scope closes.
export class Names {
    private words: TextIndex;
    // By word: is the name taken, and the next number to add to it.
    private taken: Uint32Vector;
    private next: Uint32Vector;
    // By binding: its word plus one, or zero outside its scope.
    private given: Uint32Vector;
    private open: IdList<Binding>;
    private bases: Uint32Vector;
    private numbers: Uint32Vector;

    constructor(bindings: uint32) {
        this.words = new TextIndex(0xffff_ffff);
        this.taken = new Uint32Vector(0xffff_ffff);
        this.next = new Uint32Vector(0xffff_ffff);
        this.given = zeros(bindings);
        this.open = new IdList<Binding>();
        this.bases = new Uint32Vector(0xffff_ffff);
        this.numbers = new Uint32Vector(0xffff_ffff);
    }

    enter(): uint32 {
        return this.open.count();
    }

    leave(this: mut<Names>, mark: uint32): void {
        while (this.open.count() > mark) {
            const binding = this.open.pop();
            this.taken.replace(this.given.at(binding.position) - 1, 0);
            this.given.replace(binding.position, 0);
            this.next.replace(this.bases.pop(), this.numbers.pop());
        }
    }

    private word(this: mut<Names>, text: string): uint32 {
        const word = this.words.intern(text);
        if (word === null) {
            throw new Error("Too many names in one module");
        }
        if (word === this.taken.count()) {
            this.taken.append(0);
            this.next.append(1);
        }
        return word;
    }

    give(this: mut<Names>, id: Id<Binding>, bindings: Rows<Binding>): void {
        const wanted = bindings.at(id).wanted;
        const valid = wanted !== null && bindingName(wanted) ? wanted : null;
        const plain = valid === null ? "$" : valid;
        const stem = valid === null ? "$" : concat(valid, "_");
        const base = this.word(plain);
        let number = this.next.at(base);
        this.bases.append(base);
        this.numbers.append(number);
        let word = base;
        if (valid === null || intrinsicRoot(plain) || this.taken.at(base) !== 0) {
            word = this.word(concat(stem, decimal(number)));
            while (this.taken.at(word) !== 0) {
                number += 1;
                word = this.word(concat(stem, decimal(number)));
            }
            this.next.replace(base, number + 1);
        }
        this.taken.replace(word, 1);
        this.given.replace(id.position, word + 1);
        this.open.append(id);
    }

    of(id: Id<Binding>): string {
        const word = this.given.at(id.position);
        if (word === 0) {
            throw new Error("Binding used outside its scope");
        }
        return this.words.key(word - 1);
    }
}
