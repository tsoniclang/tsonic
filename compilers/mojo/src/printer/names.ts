import { sliceUnits, unitLength } from "@platform/strings";
import { concat } from "../platform/format.js";
import { rowAt } from "@platform/list";
import type { Tree } from "../tree/tree.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Error, type mut, type uint32 } from "@platform/core";
import { numberedName } from "@base/text/digits";
import type { Binding } from "../tree/binding.js";
import type { Import } from "../tree/item.js";
import { intrinsicName } from "../tree/intrinsic.js";
import { plain } from "./words.js";
import type { Rows } from "../tree/rows.js";

// Names of the bindings in the open scopes. A name is free again when its scope closes.
export class Names {
    private words: TextIndex;
    // By word: is the name taken, and the next number to add to it.
    private taken: Uint32Vector;
    private requests: Uint32Vector;
    private planned: IdList<Binding>;
    private next: Uint32Vector;
    // By binding: its word plus one, or zero outside its scope.
    private given: Uint32Vector;
    private open: IdList<Binding>;
    private bases: Uint32Vector;
    private numbers: Uint32Vector;
    // The names of Mojo that a binding of the module hides, and what the module calls them instead.
    private hidden: Uint32Vector;
    private aliases: Uint32Vector;
    private used: Uint32Vector;

    constructor(bindings: Rows<Binding>) {
        this.words = new TextIndex(0xffff_ffff);
        this.taken = new Uint32Vector(0xffff_ffff);
        this.requests = new Uint32Vector(0xffff_ffff);
        this.planned = new IdList<Binding>();
        this.next = new Uint32Vector(0xffff_ffff);
        this.given = zeros(bindings.count());
        this.open = new IdList<Binding>();
        this.bases = new Uint32Vector(0xffff_ffff);
        this.numbers = new Uint32Vector(0xffff_ffff);
        this.hidden = new Uint32Vector(0xffff_ffff);
        this.aliases = new Uint32Vector(0xffff_ffff);
        this.used = new Uint32Vector(0xffff_ffff);
    }

    // The names of Mojo that a binding of the module can hide get another one. The definitions of the module have theirs already.
    reserve(this: mut<Names>, bindings: Rows<Binding>): void {
        for (let position: uint32 = 0; position < bindings.count(); position += 1) {
            this.hide(stemOf(bindings.row(position)));
        }
    }

    private hide(this: mut<Names>, wanted: string | null): void {
        // A keyword is a name only between its marks, which already tell it apart.
        if (wanted === null || !intrinsicName(wanted) || !plain(wanted)) {
            return;
        }
        const word = this.word(wanted);
        if (this.place(word) !== null) {
            return;
        }
        const alias = this.free(wanted, word, 1);
        this.taken.replace(alias, 1);
        this.hidden.append(word);
        this.aliases.append(alias);
        this.used.append(0);
    }

    private place(word: uint32): uint32 | null {
        for (let position: uint32 = 0; position < this.hidden.count(); position += 1) {
            if (this.hidden.at(position) === word) {
                return position;
            }
        }
        return null;
    }

    // How the module writes a name of Mojo.
    intrinsic(this: mut<Names>, name: string): string {
        if (this.hidden.count() === 0) {
            return name;
        }
        const word = this.words.lookup(name);
        const place = word === null ? null : this.place(word);
        if (place === null) {
            return name;
        }
        this.used.replace(place, 1);
        return this.words.key(this.aliases.at(place));
    }

    hiddenCount(): uint32 {
        return this.hidden.count();
    }
    hiddenName(position: uint32): string {
        return this.words.key(this.hidden.at(position));
    }
    // The other name, or null if the module never uses it.
    hiddenAlias(position: uint32): string | null {
        return this.used.at(position) === 0 ? null : this.words.key(this.aliases.at(position));
    }

    enter(): uint32 {
        return this.open.count();
    }

    // In a function of a struct `self` is the object, also behind the marks that make a word a name.
    receiver(this: mut<Names>, taken: boolean): void {
        const word = this.word("self");
        this.taken.replace(word, taken ? 1 : 0);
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
            this.requests.append(0);
        }
        return word;
    }

    // The first free name with a number.
    private free(this: mut<Names>, plain: string, base: uint32, first: uint32): uint32 {
        let number = this.next.at(base);
        if (number < first) {
            number = first;
        }
        let word = this.word(numberedName(plain, number));
        while (this.taken.at(word) !== 0 || this.requests.at(word) !== 0) {
            number += 1;
            word = this.word(numberedName(plain, number));
        }
        this.next.replace(base, number + 1);
        return word;
    }

    // Count the bindings of one native scope before assigning any suffix.
    plan(this: mut<Names>, id: Id<Binding>, bindings: Rows<Binding>): void {
        const word = this.word(bindings.at(id).suggestion);
        const count = this.requests.at(word);
        this.requests.replace(word, count + 1);
        this.planned.append(id);
    }

    allocate(this: mut<Names>, tree: Tree): void {
        for (let pass: uint32 = 0; pass < 3; pass += 1) {
            for (let i: uint32 = 0; i < this.planned.count(); i += 1) {
                const id = this.planned.at(i);
                const binding = tree.bindings.at(id);
                const priority: uint32 = binding.wanted === null ? 2 : binding.wanted === binding.suggestion ? 0 : 1;
                if (priority === pass) {
                    this.give(id, tree);
                }
            }
        }
        while (this.planned.count() !== 0) {
            const id = this.planned.pop();
            const word = this.word(tree.bindings.at(id).suggestion);
            this.requests.replace(word, 0);
        }
    }

    // The name that the author gave to the import. If it is taken, the own name of the definition
    // tells two forms of one generic declaration apart. Otherwise take words of the module path.
    imported(this: mut<Names>, item: Import, tree: Tree): void {
        const module = item.module;
        const id = item.binding;
        let stem = stemOf(tree.bindings.at(id));
        const wanted = this.word(stem);
        const own = this.word(item.name);
        if (this.taken.at(wanted) !== 0 && this.taken.at(own) === 0) {
            stem = item.name;
        }
        let end = unitLength(module);
        while (end > 0) {
            const key = this.word(stem);
            if (this.taken.at(key) === 0) {
                break;
            }
            let start = end;
            while (start > 0) {
                const unit = sliceUnits(module, start - 1, start);
                if (unit !== null && unit === ".") {
                    break;
                }
                start -= 1;
            }
            const word = sliceUnits(module, start, end);
            if (word === null) {
                throw new Error("Invalid import path component");
            }
            stem = concat(word, concat("_", stem));
            end = start === 0 ? 0 : start - 1;
        }
        this.assignName(id, tree, stem);
    }

    give(this: mut<Names>, id: Id<Binding>, tree: Tree): void {
        this.assignName(id, tree, stemOf(tree.bindings.at(id)));
    }

    private assignName(this: mut<Names>, id: Id<Binding>, tree: Tree, proposed: string): void {
        const binding = tree.bindings.at(id);
        let stem = proposed;
        let base = this.word(stem);
        if (stem === "self" && this.taken.at(base) !== 0) {
            stem = "_self";
            base = this.word(stem);
        }
        if (binding.wanted !== null && binding.wanted !== binding.suggestion && this.taken.at(base) !== 0) {
            stem = concat(stem, "_value");
            base = this.word(stem);
        }
        const alternatives = binding.alternatives;
        if (this.taken.at(base) !== 0) {
            for (let i: uint32 = 0; i < alternatives.count; i += 1) {
                const other = rowAt(tree.alternatives, alternatives.first + i);
                if (binding.capture && !plain(other)) {
                    continue;
                }
                const key = this.word(other);
                if (this.requests.at(key) === 0) {
                    stem = other;
                    base = key;
                    if (this.taken.at(base) === 0) {
                        break;
                    }
                }
            }
        }
        this.bases.append(base);
        this.numbers.append(this.next.at(base));
        const reserved = stem !== binding.suggestion && this.requests.at(base) !== 0;
        const word = this.taken.at(base) !== 0 || reserved ? this.free(stem, base, binding.firstSuffix) : base;
        this.taken.replace(word, 1);
        this.given.replace(id.position, word + 1);
        this.open.append(id);
    }

    declared(id: Id<Binding>): boolean {
        return this.given.at(id.position) !== 0;
    }

    of(id: Id<Binding>): string {
        const word = this.given.at(id.position);
        if (word === 0) {
            throw new Error("Binding used outside its scope");
        }
        return this.words.key(word - 1);
    }
}

function stemOf(binding: Binding): string {
    const stem = binding.suggestion;
    if (!binding.capture || plain(stem)) {
        return stem;
    }
    const prefixed = concat("_", stem);
    return plain(prefixed) ? prefixed : "capture";
}
