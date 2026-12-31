import { PairIndex } from "@base/identity/pair-index";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Error, type mut, type uint32 } from "@platform/core";
import { numberedName } from "@base/text/digits";
import { type Binding } from "../tree/binding.js";
import { intrinsicRoot } from "../tree/intrinsic.js";
import type { Tree } from "../tree/tree.js";
import { bindingName, memberName } from "./words.js";

// Names of the bindings in the open scopes. A name is free again when its scope closes.
export class Names {
    private words: TextIndex;
    // By word: active binding plus one and the next number to add to it.
    private taken: Uint32Vector;
    private next: Uint32Vector;
    private counts: Uint32Vector;
    // By binding: its word plus one, or zero outside its scope.
    private given: Uint32Vector;
    private hidden: Uint32Vector;
    private open: IdList<Binding>;
    private bases: Uint32Vector;
    private numbers: Uint32Vector;

    constructor(bindings: uint32) {
        this.words = new TextIndex(0xffff_ffff);
        this.taken = new Uint32Vector(0xffff_ffff);
        this.next = new Uint32Vector(0xffff_ffff);
        this.counts = new Uint32Vector(0xffff_ffff);
        this.given = zeros(bindings);
        this.hidden = zeros(bindings);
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
            this.taken.replace(this.given.at(binding.position) - 1, this.hidden.at(binding.position));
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
        this.hidden.replace(id.position, this.taken.at(word));
        this.taken.replace(word, id.position + 1);
        this.given.replace(id.position, word + 1);
    }

    private plain(this: mut<Names>, id: Id<Binding>, base: uint32): boolean {
        if (this.given.at(id.position) !== 0) {
            return true;
        }
        if (this.counts.at(base) !== 1 || this.taken.at(base) !== 0) {
            return false;
        }
        const wanted = this.words.key(base);
        if (!bindingName(wanted) || intrinsicRoot(wanted)) {
            return false;
        }
        this.reserve(id, base);
        return true;
    }

    // Account for a local competing with an import only if both are used together.
    private conflicts(this: mut<Names>, tree: Tree): void {
        if (tree.captures.count() === 0) {
            return;
        }
        let locals = new PairIndex();
        for (let i: uint32 = 0; i < tree.bindings.count(); i += 1) {
            const binding = tree.bindings.row(i);
            const routine = binding.routine;
            if (routine !== null) {
                const word = this.word(binding.wanted);
                locals.insert(routine, word, 1);
            }
        }
        for (let i: uint32 = 0; i < tree.captures.count(); i += 1) {
            const binding = tree.bindings.row(tree.captures.rightAt(i));
            if (binding.firstSuffix !== null) {
                const word = this.word(binding.wanted);
                if (locals.lookup(tree.captures.leftAt(i), word) !== null) {
                    this.counts.replace(word, 1);
                }
            }
        }
    }

    private available(tree: Tree, binding: Binding, word: uint32): boolean {
        const enclosing = this.taken.at(word);
        if (enclosing === 0) {
            return true;
        }
        const routine = binding.routine;
        return (
            routine !== null &&
            tree.bindings.row(enclosing - 1).module &&
            tree.captures.lookup(routine, enclosing - 1) === null
        );
    }

    // Reserve the whole group before allocating suffixes. In particular an earlier save
    // cannot take a later declaration's name, including an authored name ending in _2.
    assign(this: mut<Names>, mark: uint32, tree: Tree): void {
        if (mark === 0) {
            this.conflicts(tree);
        }
        const end = this.open.count();
        for (let i = mark; i < end; i += 1) {
            const id = this.open.at(i);
            const row = tree.bindings.at(id);
            const wanted = memberName(row.wanted) ? row.wanted : "value";
            const base = this.word(wanted);
            this.bases.append(base);
            this.numbers.append(this.next.at(base));
            const count = this.counts.at(base);
            this.counts.replace(base, count + 1);
            if (
                row.firstSuffix === null &&
                this.available(tree, row, base) &&
                bindingName(wanted) &&
                !intrinsicRoot(wanted)
            ) {
                this.reserve(id, base);
            }
        }
        // The counts table protects every first choice from being taken as an alternative.
        for (let i = mark; i < end; i += 1) {
            const id = this.open.at(i);
            const alternatives = tree.bindings.at(id).alternatives;
            const base = this.bases.at(i);
            if (alternatives === null || this.plain(id, base)) {
                continue;
            }
            for (let j: uint32 = 0; j < alternatives.count; j += 1) {
                const choice = tree.spellings.at(tree.spellings.item(alternatives, j));
                if (!bindingName(choice) || intrinsicRoot(choice)) {
                    continue;
                }
                const word = this.word(choice);
                if (word !== base && this.taken.at(word) === 0 && this.counts.at(word) === 0) {
                    this.reserve(id, word);
                    const count = this.counts.at(base);
                    this.counts.replace(base, count - 1);
                    break;
                }
            }
        }
        // A later alternative may have left just one user of the first spelling.
        for (let i = mark; i < end; i += 1) {
            const id = this.open.at(i);
            const base = this.bases.at(i);
            this.plain(id, base);
        }
        for (let i = mark; i < end; i += 1) {
            const id = this.open.at(i);
            const base = this.bases.at(i);
            this.counts.replace(base, 0);
            if (this.given.at(id.position) !== 0) {
                continue;
            }
            const wanted = this.words.key(base);
            const first: uint32 = this.taken.at(base) !== 0 ? 2 : (tree.bindings.at(id).firstSuffix ?? 2);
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
