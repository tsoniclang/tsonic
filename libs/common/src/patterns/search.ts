import { Arc } from "../arc";
import { replace } from "../ownership";
import { next, Position, checkedUnit, start } from "../text/positions";
import { Pattern } from "./program";
import { Work } from "./work";
import { run } from "./machine";
import { Hit } from "./hit";

class Dynamic {
    private readonly pattern: Pattern;

    constructor(pattern: owned<Pattern>) {
        this.pattern = move(pattern);
    }

    find(text: string, from: Position): Hit | null {
        return search(this.pattern, text, from);
    }

    test(text: string): boolean {
        return first(this.pattern, text, start(text)) !== null;
    }
}

export type Prepared = Pattern | Arc<Dynamic>;

export function shared(pattern: owned<Pattern>): Prepared {
    return new Arc<Dynamic>(new Dynamic(move(pattern)));
}

// A call owns only its cursor and pending alternatives.
function first(pattern: Pattern, text: string, from: Position): Work | null {
    let at = from;
    while (true) {
        let work = new Work(at, pattern.captures);
        if (run(text, pattern, work)) {
            return move(work);
        }
        const after = text.next(at);
        if (after === null) {
            return null;
        }
        at = after;
    }
}

function search(pattern: Pattern, text: string, from: Position): Hit | null {
    let work = first(pattern, text, from);
    if (work === null) {
        return null;
    }
    const groups = replace(work.captures, []);
    return new Hit(pattern.names, text, move(groups));
}

export function find(source: Prepared, text: string, from: Position): Hit | null {
    checkedUnit(text, from);
    if (is<Pattern>(source)) {
        return search(source, text, from);
    }
    return source.value.find(text, from);
}

export function test(source: Prepared, text: string): boolean {
    if (is<Pattern>(source)) {
        return first(source, text, start(text)) !== null;
    }
    return source.value.test(text);
}
