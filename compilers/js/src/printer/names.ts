import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Error, type mut, type uint32 } from "@platform/core";
import { numberedName } from "@base/text/digits";
import { type Binding } from "../tree/binding.js";
import { intrinsicRoot } from "../tree/intrinsic.js";
import type { Rows } from "../tree/rows.js";
import { bindingName, memberName } from "./words.js";

// Names of the bindings in the open scopes. A name is free again when its scope closes.
export class Names {
    private words: TextIndex;
    // By word: is the name taken, and the next number to add to it.
    private taken: Uint32Vector;
    private next: Uint32Vector;
    private counts: Uint32Vector;
    // By binding: its word plus one, or zero outside its scope.
    private given: Uint32Vector;
    private open: IdList<Binding>;
    private bases: Uint32Vector;
    private numbers: Uint32Vector;

    constructor(bindings: uint32) {
        this.words = new TextIndex(0xffff_ffff);
        this.taken = new Uint32Vector(0xffff_ffff);
        this.next = new Uint32Vector(0xffff_ffff);
        this.counts = new Uint32Vector(0xffff_ffff);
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
            this.counts.append(0);
        }
        return word;
    }

    add(this: mut<Names>, id: Id<Binding>): void {
        this.open.append(id);
    }

    private reserve(this: mut<Names>, id: Id<Binding>, word: uint32): void {
        this.taken.replace(word, 1);
        this.given.replace(id.position, word + 1);
    }

    // Reserve the whole group before allocating suffixes. In particular an earlier save
    // cannot take a later declaration's name, including an authored name ending in _2.
    assign(this: mut<Names>, mark: uint32, bindings: Rows<Binding>): void {
        const end = this.open.count();
        for (let i = mark; i < end; i += 1) {
            const id = this.open.at(i);
            const row = bindings.at(id);
            const wanted = memberName(row.wanted) ? row.wanted : "value";
            const base = this.word(wanted);
            this.bases.append(base);
            this.numbers.append(this.next.at(base));
            const count = this.counts.at(base);
            this.counts.replace(base, count + 1);
            if (
                row.firstSuffix === null &&
                this.taken.at(base) === 0 &&
                bindingName(wanted) &&
                !intrinsicRoot(wanted)
            ) {
                this.reserve(id, base);
            }
        }
        for (let i = mark; i < end; i += 1) {
            const base = this.bases.at(i);
            if (this.counts.at(base) === 1 && this.taken.at(base) === 0) {
                const wanted = this.words.key(base);
                if (bindingName(wanted) && !intrinsicRoot(wanted)) {
                    const id = this.open.at(i);
                    this.reserve(id, base);
                }
            }
            this.counts.replace(base, 0);
        }
        for (let i = mark; i < end; i += 1) {
            const id = this.open.at(i);
            if (this.given.at(id.position) !== 0) {
                continue;
            }
            const base = this.bases.at(i);
            const wanted = this.words.key(base);
            const first: uint32 = bindings.at(id).firstSuffix ?? 2;
            let number = this.next.at(base);
            if (number < first) {
                number = first;
            }
            let word = this.word(numberedName(wanted, number));
            while (this.taken.at(word) !== 0) {
                number += 1;
                word = this.word(numberedName(wanted, number));
            }
            this.next.replace(base, number + 1);
            this.reserve(id, word);
        }
    }

    of(id: Id<Binding>): string {
        const word = this.given.at(id.position);
        if (word === 0) {
            throw new Error("Binding used outside its scope");
        }
        return this.words.key(word - 1);
    }
}
