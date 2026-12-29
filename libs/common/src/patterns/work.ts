import { Copy } from "lang:capabilities";
import { Position } from "../text/positions";

// Pending actions link to their continuations by one-based index. A retry
// keeps a link even after the preferred path has taken its actions.
export class Span implements Copy {
    readonly start: Position;
    readonly end: Position;

    constructor(start: Position, end: Position) {
        this.start = start;
        this.end = end;
    }
}

export type Capture = { span: Span | null; name: string | null };

export class Enter implements Copy {
    readonly choice: uint32;
    readonly back: boolean;

    constructor(choice: uint32, back: boolean) {
        this.choice = choice;
        this.back = back;
    }
}

export class Sequence implements Copy {
    readonly choice: uint32;
    readonly offset: uint32;
    readonly back: boolean;

    constructor(choice: uint32, offset: uint32, back: boolean) {
        this.choice = choice;
        this.offset = offset;
        this.back = back;
    }
}

export class EndGroup implements Copy {
    readonly capture: uint32;
    readonly start: Position;

    constructor(capture: uint32, start: Position) {
        this.capture = capture;
        this.start = start;
    }
}

export class EndLook implements Copy {
    readonly depth: uint32;
    readonly start: Position;
    readonly negative: boolean;

    constructor(depth: uint32, start: Position, negative: boolean) {
        this.depth = depth;
        this.start = start;
        this.negative = negative;
    }
}

export class Iteration implements Copy {
    readonly term: Sequence;
    readonly count: string;
    readonly previous: Position | null;

    constructor(term: Sequence, count: string, previous: Position | null) {
        this.term = term;
        this.count = count;
        this.previous = previous;
    }
}

export class Attempt implements Copy {
    readonly term: Sequence;
    readonly count: string;

    readonly optional: boolean;

    constructor(term: Sequence, count: string, optional: boolean) {
        this.optional = optional;
        this.term = term;
        this.count = count;
    }
}

export type Action = Enter | Sequence | EndGroup | EndLook | Iteration | Attempt;

class Frame implements Copy {
    readonly action: Action;
    readonly next: uint32;

    constructor(action: Action, next: uint32) {
        this.action = action;
        this.next = next;
    }
}

class Retry implements Copy {
    readonly link: uint32;
    readonly at: Position;
    readonly mark: uint32;

    constructor(link: uint32, at: Position, mark: uint32) {
        this.link = link;
        this.at = at;
        this.mark = mark;
    }
}

class Change implements Copy {
    readonly capture: uint32;
    readonly old: Span | null;

    constructor(capture: uint32, old: Span | null) {
        this.capture = capture;
        this.old = old;
    }
}

export class Work {
    at: Position;
    captures: Capture[];
    private top: uint32;
    private pending: Frame[];
    private retries: Retry[];
    private changes: Change[];

    constructor(at: Position, groups: uint32) {
        this.at = at;
        this.captures = [];
        for (let i: uint32 = 0; i <= groups; i += 1) {
            this.captures.push({ span: null, name: null });
        }
        this.top = 0;
        this.pending = [];
        this.retries = [];
        this.changes = [];
    }

    put(this: mut<Work>, index: uint32, span: Span | null): void {
        if (this.retries.len() !== 0) {
            this.changes.push(new Change(index, this.captures[index].span));
        }
        this.captures[index].span = span;
    }

    push(this: mut<Work>, action: Action): void {
        this.pending.push(new Frame(action, this.top));
        this.top = this.pending.len();
    }

    pop(this: mut<Work>): Action | null {
        if (this.top === 0) {
            return null;
        }
        const frame = this.pending[this.top - 1];
        this.top = frame.next;
        return frame.action;
    }

    depth(): uint32 {
        return this.retries.len();
    }

    commit(this: mut<Work>, depth: uint32): void {
        while (this.retries.len() > depth) {
            this.retries.pop();
        }
    }

    save(this: mut<Work>): void {
        this.retries.push(new Retry(this.top, this.at, this.changes.len()));
    }

    later(this: mut<Work>, action: Action): void {
        const start = this.top;
        this.push(action);
        this.save();
        this.top = start;
    }

    retry(this: mut<Work>): boolean {
        const point = this.retries.pop();
        if (point === null) {
            return false;
        }
        this.top = point.link;
        this.at = point.at;
        while (this.changes.len() > point.mark) {
            const index = this.changes.len() - 1;
            const change = this.changes.remove(index);
            this.captures[change.capture].span = change.old;
        }
        return true;
    }
}
