import { unitCount, unit, part, same } from "./units";
import { blank, decoded, Token } from "./token";
import { Jump, validate, locate } from "./scan";
import { field } from "./path";

export const nullKind: uint32 = 0;
export const booleanKind: uint32 = 1;
export const numberKind: uint32 = 2;
export const stringKind: uint32 = 3;
export const arrayKind: uint32 = 4;
export const objectKind: uint32 = 5;

// A token begins strictly before the end of its source.
const missing: uint32 = 4294967295;
export type Place = { at: uint32, id: uint32 };

export class Document {
    readonly source: borrow<string, source>;
    jumps: Jump[];

    constructor(source: string, jumps: owned<Jump[]>) {
        this.source = source;
        this.jumps = move(jumps);
    }

    code(at: uint32): uint32 {
        return unsafe(() => unit(this.source, at));
    }

    space(at: uint32): uint32 {
        let p = at;
        while (blank(this.code(p))) p += 1;
        return p;
    }

    root(): Place { return { at: this.space(0), id: 0 }; }

    kind(p: Place): uint32 {
        if (p.at === missing) return nullKind;
        const c = this.code(p.at);
        if (c === 123) return objectKind;
        if (c === 91) return arrayKind;
        if (c === 34) return stringKind;
        if (c === 110) return nullKind;
        if (c === 116 || c === 102) return booleanKind;
        return numberKind;
    }

    text(p: mut<Place>): string {
        let t = new Token(this.source, p.at);
        const value = t.text(true);
        p.at = t.at;
        return value;
    }

    // A container's children have a cursor of their own. The enclosing
    // cursor can already point past it, even for fields read out of order.
    enter(p: mut<Place>, expected: uint32, name: string): Place {
        this.require(p, expected, name);
        const start: Place = { at: p.at, id: p.id };
        p.at = this.jumps[p.id].end;
        p.id = this.jumps[p.id].after;
        return move(start);
    }

    after(p: Place): Place {
        let at = this.space(p.at);
        if (this.code(at) === 44) at = this.space(at + 1);
        return { at, id: p.id };
    }

    colon(p: Place): Place {
        return { at: this.space(this.space(p.at) + 1), id: p.id };
    }

    // The syntax pass has proved the spelling. Stop at its first separator.
    endOfWord(start: uint32): uint32 {
        let at = start + 1;
        while (true) {
            const c = this.code(at);
            if (c <= 32 || c === 44 || c === 93 || c === 125 || c === 128) return at;
            at += 1;
        }
    }

    spelling(p: Place, end: uint32): string {
        return unsafe(() => part(this.source, p.at, end));
    }

    first(p: Place): Place { return { at: this.space(p.at + 1), id: p.id + 1 }; }

    more(p: Place): boolean {
        const c = this.code(p.at);
        return c !== 93 && c !== 125;
    }

    next(p: Place): Place {
        const c = this.code(p.at);
        let end: uint32 = 0;
        let id = p.id;
        if (c === 123 || c === 91) {
            end = this.jumps[id].end;
            id = this.jumps[id].after;
        } else if (c === 34) {
            let t = new Token(this.source, p.at);
            t.text(false);
            end = t.at;
        } else end = this.endOfWord(p.at);
        return this.after({ at: end, id });
    }

    // p points at a member name. The following colon is known to be present.
    member(p: Place): Place {
        let t = new Token(this.source, p.at);
        t.text(false);
        return { at: this.space(this.space(t.at) + 1), id: p.id };
    }

    size(p: Place): uint32 {
        const obj = this.code(p.at) === 123;
        let child = this.first(p);
        let n: uint32 = 0;
        while (this.more(child)) {
            if (obj) child = this.member(child);
            child = this.next(child);
            n += 1;
        }
        return n;
    }

    present(p: Place): boolean { return p.at !== missing; }

    find(parent: Place, key: string, next: Place): Place {
        const length = unitCount(key);
        let p: Place = { at: next.at, id: next.id };
        let hint = true;
        while (true) {
            if (this.more(p)) {
                let t = new Token(this.source, p.at);
                t.text(false);
                const first = p.at + 1;
                const n = t.at - first - 1;
                const matches = t.escaped ? decoded(this.source, p.at) === key
                    : n === length && unsafe(() => same(this.source, first, key, 0, n));
                const at = this.space(this.space(t.at) + 1);
                if (matches) return { at, id: p.id };
                if (!hint) p = this.next({ at, id: p.id });
            } else if (!hint) break;
            if (hint) {
                hint = false;
                p = this.first(parent);
            }
        }
        return { at: missing, id: 0 };
    }

    error(p: Place, message: string): Error {
        const here = locate(this.source, p.at);
        return new Error(`${here.path} — ${message} at UTF-16 offset ${here.offset}`);
    }

    require(p: Place, kind: uint32, name: string): void {
        if (this.kind(p) !== kind) throw this.error(p, "expected " + name);
    }

    required(parent: Place, key: string, next: Place): Place {
        const child = this.find(parent, key, next);
        if (!this.present(child)) {
            const here = locate(this.source, parent.at);
            throw new Error(here.path + field(key) + " — missing required field");
        }
        return move(child);
    }
}

export function scan(source: string): Document {
    return new Document(source, validate(source));
}
