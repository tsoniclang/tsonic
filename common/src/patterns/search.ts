import { Position } from "lang:text";
import { groupIndex, Pattern } from "./program";
import { Span, Work } from "./work";
import { Unicode } from "./unicode";
import { run } from "./machine";

export class Hit {
    readonly text: string;
    readonly start: Position;
    readonly end: Position;
    private readonly names: Map<string, uint32>;
    private readonly captures: (Span | null)[];

    constructor(pattern: Pattern, text: string, start: Position, end: Position, captures: owned<(Span | null)[]>) {
        this.text = text;
        this.start = start;
        this.end = end;
        this.captures = move(captures);
        let names = new Map<string, uint32>();
        for (const entry of pattern.names) names.set(entry.key, entry.value);
        this.names = move(names);
    }

    range(index: string | uint32): Span | null {
        return this.captures[groupIndex(this.names, this.captures.count - 1, index)];
    }

    group(index: string | uint32): string | null {
        const span = this.range(index);
        return span === null ? null : this.text.slice(span.start, span.end);
    }
}

export function search(data: Unicode, pattern: Pattern, text: string, from: Position): Hit | null {
    // Compare once to check the original text, including for an empty pattern.
    let at = from === text.start ? text.start : from;
    while (true) {
        let work = new Work(at, pattern.captures);
        if (run(data, pattern, work)) {
            const end = work.at;
            const groups = move(work.captures);
            work.captures = [];
            return new Hit(pattern, text, at, end, move(groups));
        }
        const after = at.next();
        if (after === null) return null;
        at = after;
    }
}

export class Scan {
    private readonly text: string;
    private from: Position | null;

    constructor(text: string) {
        this.text = text;
        this.from = text.start;
    }

    next(this: mut<Scan>, data: Unicode, pattern: Pattern): Hit | null {
        const from = this.from;
        if (from === null) return null;
        const hit = search(data, pattern, this.text, from);
        if (hit === null) {
            this.from = null;
            return null;
        }
        this.from = hit.start === hit.end ? hit.end.next() : hit.end;
        return move(hit);
    }
}

export function replace(data: Unicode, pattern: Pattern, text: string, by: string | ((hit: Hit) => string), all: boolean): string {
    let scan = new Scan(text);
    let start = text.start;
    let parts: string[] = [];
    while (true) {
        const hit = scan.next(data, pattern);
        if (hit === null) break;
        parts.add(text.slice(start, hit.start));
        switch (by) {
            case is<string>: parts.add(by);
            default: parts.add(by(hit));
        }
        start = hit.end;
        if (!all) break;
    }
    parts.add(text.slice(start, text.end));
    return parts.join("");
}

export function divide(data: Unicode, pattern: Pattern, text: string): string[] {
    let pieces: string[] = [];
    let start = text.start;
    let from = start;
    if (text.isEmpty && search(data, pattern, text, start) !== null) return move(pieces);
    while (from !== text.end) {
        const hit = search(data, pattern, text, from);
        if (hit === null || hit.start === text.end) break;
        if (hit.end === start) from = start.next() ?? text.end;
        else {
            pieces.add(text.slice(start, hit.start));
            start = hit.end;
            from = start;
        }
    }
    pieces.add(text.slice(start, text.end));
    return move(pieces);
}
