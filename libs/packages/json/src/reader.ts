import { code as textCode, after as textAfter, Position, end, slice, start } from "common:text";
import { Token, plainEnd, advance, endCode } from "./token";
import { Jump, validate, locate } from "./scan";
import { field } from "./path";

export const nullKind: uint32 = 0;
export const booleanKind: uint32 = 1;
export const numberKind: uint32 = 2;
export const stringKind: uint32 = 3;
export const arrayKind: uint32 = 4;
export const objectKind: uint32 = 5;

// A token begins strictly before the end of its source.
export type Place = { at: Position; id: uint32 };

export class Document {
    readonly source: borrow<string, source>;
    jumps: Jump[];

    constructor(source: string, jumps: owned<Jump[]>) {
        this.source = source;
        this.jumps = move(jumps);
    }

    code(at: Position): uint32 {
        return this.source.textCode(at) ?? endCode;
    }
    advance(at: Position): Position {
        return advance(this.source, at);
    }

    // Outside validated strings, only whitespace has a code at most 32.
    space(at: Position): Position {
        let p = at;
        while (this.code(p) <= 32) {
            p = advance(this.source, p);
        }
        return p;
    }

    root(): Place {
        return { at: this.space(this.source.start()), id: 0 };
    }

    kind(p: Place): uint32 {
        if (p.at.compare(this.source.end()) === 0) {
            return nullKind;
        }
        const c = this.code(p.at);
        if (c === 123) {
            return objectKind;
        }
        if (c === 91) {
            return arrayKind;
        }
        if (c === 34) {
            return stringKind;
        }
        if (c === 110) {
            return nullKind;
        }
        if (c === 116 || c === 102) {
            return booleanKind;
        }
        return numberKind;
    }

    text(p: mut<Place>): string {
        const start = advance(this.source, p.at);
        const end = plainEnd(this.source, start);
        if (this.code(end) === 34) {
            p.at = advance(this.source, end);
            return this.source.slice(start, end);
        }
        let t = new Token(this.source, end);
        const value = t.rest(start, true);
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

    after(p: mut<Place>): void {
        let at = p.at;
        let c = this.code(at);
        while (c <= 32) {
            at = advance(this.source, at);
            c = this.code(at);
        }
        p.at = c === 44 ? this.space(advance(this.source, at)) : at;
    }

    colon(p: Place): Place {
        return { at: this.space(advance(this.source, this.space(p.at))), id: p.id };
    }

    // The syntax pass has proved the spelling. Stop at its first separator.
    endOfWord(start: Position): Position {
        let at = advance(this.source, start);
        while (true) {
            const c = this.code(at);
            if (c <= 32 || c === 44 || c === 93 || c === 125 || c === endCode) {
                return at;
            }
            at = advance(this.source, at);
        }
    }

    spelling(p: Place, end: Position): string {
        return this.source.slice(p.at, end);
    }

    first(p: Place): Place {
        return { at: this.space(advance(this.source, p.at)), id: p.id + 1 };
    }

    more(p: Place): boolean {
        const c = this.code(p.at);
        return c !== 93 && c !== 125;
    }

    next(p: Place): Place {
        const c = this.code(p.at);
        let end = p.at;
        let id = p.id;
        if (c === 123 || c === 91) {
            end = this.jumps[id].end;
            id = this.jumps[id].after;
        } else if (c === 34) {
            let t = new Token(this.source, p.at);
            t.text(false);
            end = t.at;
        } else {
            end = this.endOfWord(p.at);
        }
        let next: Place = { at: end, id };
        this.after(next);
        return move(next);
    }

    // p points at a member name. The following colon is known to be present.
    member(p: Place): Place {
        let t = new Token(this.source, p.at);
        t.text(false);
        return { at: this.space(advance(this.source, this.space(t.at))), id: p.id };
    }

    size(p: Place): uint32 {
        const obj = this.code(p.at) === 123;
        let child = this.first(p);
        let n: uint32 = 0;
        while (this.more(child)) {
            if (obj) {
                child = this.member(child);
            }
            child = this.next(child);
            n += 1;
        }
        return n;
    }

    present(p: Place): boolean {
        return p.at.compare(this.source.end()) !== 0;
    }

    // Compare the raw range when the name is plain. The syntax pass
    // proved that the colon and value follow the closing quote.
    private matches(p: mut<Place>, key: string): boolean {
        const start = advance(this.source, p.at);
        const end = plainEnd(this.source, start);
        let matches = false;
        if (this.code(end) === 34) {
            const after = this.source.textAfter(start, key);
            matches = after !== null && after.compare(end) === 0;
            p.at = advance(this.source, end);
        } else {
            let t = new Token(this.source, end);
            matches = t.rest(start, true) === key;
            p.at = t.at;
        }
        p.at = this.space(advance(this.source, this.space(p.at)));
        return matches;
    }

    find(parent: Place, key: string, label: string, p: mut<Place>): void {
        if (this.present(p)) {
            const after = this.source.textAfter(p.at, label);
            if (after !== null) {
                p.at = this.space(after);
                return;
            }
            if (this.more(p) && this.matches(p, key)) {
                return;
            }
        }
        let child = this.first(parent);
        while (this.more(child)) {
            if (this.matches(child, key)) {
                p.at = child.at;
                p.id = child.id;
                return;
            }
            child = this.next(child);
        }
        p.at = this.source.end();
    }

    error(p: Place, message: string): Error {
        const here = locate(this.source, p.at);
        return new Error(`${here.path} — ${message} at UTF-16 offset ${here.offset}`);
    }

    require(p: Place, kind: uint32, name: string): void {
        if (this.kind(p) !== kind) {
            throw this.error(p, "expected " + name);
        }
    }

    required(parent: Place, key: string, label: string, child: mut<Place>): void {
        this.find(parent, key, label, child);
        if (!this.present(child)) {
            const here = locate(this.source, parent.at);
            throw new Error(here.path + field(key) + " — missing required field");
        }
    }
}

export function scan(source: string): Document {
    return new Document(source, validate(source));
}
