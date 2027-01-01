import { Set } from "common:collections";
import { code, previous, after, Position, join, start } from "common:text";
import { Token, decoded, advance, endCode } from "./token";
import { field, maxDepth, depthMessage } from "./path";

export type Jump = { end: Position; after: uint32 };
type Open = { object: boolean; id: uint32; count: uint32; name: Position | null };
type Name = { start: Position; end: Position; escaped: boolean };
type Location = { path: string; offset: uint32 };

function matches(source: string, raw: Name, text: string): boolean {
    const end = source.after(advance(source, raw.start), text);
    const last = source.previous(raw.end);
    return end !== null && last !== null && end.compare(last) === 0;
}

function equal(source: string, left: Name, right: Name): boolean {
    if (left.escaped && right.escaped) {
        return decoded(source, left.start) === decoded(source, right.start);
    }
    if (left.escaped) {
        return matches(source, right, decoded(source, left.start));
    }
    if (right.escaped) {
        return matches(source, left, decoded(source, right.start));
    }
    let a = left.start;
    let b = right.start;
    while (a.compare(left.end) !== 0 && b.compare(right.end) !== 0) {
        if ((source.code(a) ?? endCode) !== (source.code(b) ?? endCode)) {
            return false;
        }
        a = advance(source, a);
        b = advance(source, b);
    }
    return a.compare(left.end) === 0 && b.compare(right.end) === 0;
}

// An object keeps up to eight ranges. Larger objects own a temporary set.
// Only the open containers need storage for duplicate detection.
class Names {
    small: Name[];
    used: uint32;
    large: Set<string>[];

    constructor() {
        this.small = [];
        this.used = 0;
        this.large = [];
    }

    insert(this: mut<Names>, source: string, count: uint32, key: owned<Name>): void {
        if (count < 8) {
            const base = this.used - count;
            for (let i = base; i < this.used; i += 1) {
                if (equal(source, this.small[i], key)) {
                    throw new Error("duplicate name");
                }
            }
            if (this.used === this.small.len()) {
                this.small.push(move(key));
            } else {
                this.small[this.used] = move(key);
            }
            this.used += 1;
            return;
        }
        if (count === 8) {
            let names = new Set<string>();
            for (let i = this.used - 8; i < this.used; i += 1) {
                names.insert(decoded(source, this.small[i].start));
            }
            this.large.push(move(names));
        }
        const last = this.large.len() - 1;
        const name = decoded(source, key.start);
        if (this.large[last].contains(name)) {
            throw new Error("duplicate name");
        }
        this.large[last].insert(name);
    }

    close(this: mut<Names>, count: uint32): void {
        if (count > 8) {
            this.large.pop();
        }
        const n: uint32 = count > 8 ? 8 : count;
        this.used -= n;
    }
}

class Scanner {
    token: origins<Token, source>;
    open: Open[];
    jumps: Jump[];
    names: Names;
    stop: Position | null;

    constructor(source: string, stop: Position | null) {
        this.token = new Token(source, source.start());
        this.open = [];
        this.jumps = [];
        this.names = new Names();
        this.stop = stop;
    }

    done(this: mut<Scanner>): void {
        if (this.open.len() === 0) {
            return;
        }
        const p = this.open.len() - 1;
        this.open[p].count += 1;
        if (this.stop !== null) {
            this.open[p].name = null;
        }
    }

    value(this: mut<Scanner>): void {
        const c = this.token.current;
        if (c !== 123 && c !== 91) {
            if (c === 34) {
                this.token.text(false);
            } else {
                this.token.word();
            }
            this.done();
            return;
        }
        if (this.open.len() === maxDepth) {
            throw new Error(depthMessage);
        }
        const id = this.jumps.len();
        if (this.stop === null) {
            this.jumps.push({ end: this.token.at, after: 0 });
        }
        this.open.push({ object: c === 123, id, count: 0, name: null });
        this.token.take();
    }

    close(this: mut<Scanner>, p: uint32): void {
        this.token.take();
        if (this.stop === null) {
            if (this.open[p].object) {
                this.names.close(this.open[p].count);
            }
            const id = this.open[p].id;
            this.jumps[id].end = this.token.at;
            this.jumps[id].after = this.jumps.len();
        }
        this.open.pop();
        this.done();
    }

    member(this: mut<Scanner>, p: uint32): void {
        const start = this.token.at;
        this.token.text(false);
        // A malformed key still belongs to the enclosing object.
        if (this.stop !== null) {
            this.open[p].name = start;
        } else {
            const key: Name = { start, end: this.token.at, escaped: this.token.escaped };
            this.names.insert(this.token.source, this.open[p].count, move(key));
        }
    }

    reached(): boolean {
        const target = this.stop;
        return target !== null && target.compare(this.token.at) === 0;
    }

    scan(this: mut<Scanner>): void {
        this.token.space();
        if (this.reached()) {
            return;
        }
        this.value();
        while (this.open.len() !== 0) {
            this.token.space();
            if (this.reached()) {
                return;
            }
            const p = this.open.len() - 1;
            const obj = this.open[p].object;
            const close: uint32 = obj ? 125 : 93;
            if (this.token.current === close) {
                this.close(p);
                continue;
            }
            if (this.open[p].count !== 0) {
                this.token.expect(44);
                this.token.space();
            }
            if (obj) {
                this.member(p);
                if (this.reached()) {
                    return;
                }
                this.token.space();
                this.token.expect(58);
                this.token.space();
            }
            if (this.reached()) {
                return;
            }
            this.value();
        }
        this.token.space();
        if (this.token.current !== endCode) {
            throw new Error("trailing input");
        }
    }

    path(): string {
        let parts: string[] = ["$"];
        for (const frame of this.open) {
            if (!frame.object) {
                parts.push(`[${frame.count}]`);
            } else {
                const name = frame.name;
                if (name !== null) {
                    parts.push(field(decoded(this.token.source, name)));
                }
            }
        }
        return parts.join("");
    }
}

// Replay the same grammar up to a value, a syntax failure or a writer prefix.
// A failing token leaves its enclosing frames in place.
export function locate(source: string, at: Position): Location {
    let s = new Scanner(source, at);
    try {
        s.scan();
    } catch (error) {
        if (s.token.at.compare(at) !== 0) {
            throw move(error);
        }
    }
    let offset: uint32 = 0;
    let p = source.start();
    while (p.compare(at) !== 0) {
        offset += (source.code(p) ?? 0) > 65535 ? 2 : 1;
        p = advance(source, p);
    }
    return { path: s.path(), offset };
}

export function validate(source: string): Jump[] {
    let s = new Scanner(source, null);
    try {
        s.scan();
    } catch (error) {
        const here = locate(source, s.token.at);
        throw new Error(`${here.path} at UTF-16 offset ${here.offset} — ${error.message}`);
    }
    const { jumps } = move(s);
    return move(jumps);
}
