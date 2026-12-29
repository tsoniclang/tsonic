import { Arc } from "../arc";
import { replace } from "../ownership";
import { Position, start } from "../text/positions";
import { Pattern } from "./program";
import { Work } from "./work";
import { unicode } from "./unicode";
import { run } from "./machine";
import { Hit } from "./hit";

export type Prepared = Pattern | Arc<Pattern>;

export function shared(pattern: owned<Pattern>): Prepared {
    return new Arc<Pattern>(move(pattern));
}

function program(source: Prepared): borrow<Pattern, source> {
    if (is<Pattern>(source)) {
        return source;
    }
    return source.value;
}

// A call owns only its cursor and pending alternatives.
function first(pattern: Pattern, from: Position): Work | null {
    let at = from;
    while (true) {
        let work = new Work(at, pattern.captures);
        if (run(unicode, pattern, work)) {
            return move(work);
        }
        const after = at.next();
        if (after === null) {
            return null;
        }
        at = after;
    }
}

export function find(source: Prepared, text: string, from: Position): Hit | null {
    from.compare(start(text));
    const pattern: borrow<Pattern> = program(source);
    let work = first(pattern, from);
    if (work === null) {
        return null;
    }
    const groups = replace(work.captures, []);
    return new Hit(pattern.names, text, move(groups));
}

export function test(source: Prepared, text: string): boolean {
    return first(program(source), start(text)) !== null;
}
