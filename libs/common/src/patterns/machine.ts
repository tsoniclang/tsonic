import { previous, code, next, start, end as lastPosition, slice } from "../text/positions";
import { compare, byteCount, fromCode } from "../text/scalars";
import {
    Pattern,
    Alternative,
    Atom,
    Repeat,
    Term,
    Assertion,
    Group,
    Range,
    Predicate,
    Boundary,
    Dot,
    Reference,
    CharacterClass,
} from "./program";
import { Action, Attempt, EndGroup, EndLook, Enter, Iteration, Sequence, Span, Work } from "./work";
import { canonical } from "./unicode";
import { accepts, boundary, inClass, line } from "./sets";

function reference(text: string, work: mut<Work>, index: uint32, back: boolean, fold: boolean): boolean {
    const span = work.captures[index].span;
    if (span === null) {
        return true;
    }
    let cursor = back ? span.end : span.start;
    const stop = back ? span.start : span.end;
    while (cursor.compare(stop) !== 0) {
        if (back) {
            const prior = text.previous(work.at);
            if (prior === null) {
                return false;
            }
            work.at = prior;
            cursor = text.previous(cursor) ?? span.start;
        }
        const a = text.code(work.at);
        const b = text.code(cursor);
        if (a === null || b === null) {
            return false;
        }
        if (a !== b && (!fold || canonical(a) !== canonical(b))) {
            return false;
        }
        if (!back) {
            work.at = text.next(work.at) ?? work.at;
            cursor = text.next(cursor) ?? stop;
        }
    }
    return true;
}

function consume(text: string, pattern: Pattern, atom: Atom, work: mut<Work>, back: boolean): boolean {
    switch (atom) {
        case is<Boundary>:
            return boundary(text, atom.kind, work.at, pattern.options.multiline, pattern.options.ignoreCase);
        case is<Reference>:
            return reference(text, work, pattern.group(atom.key), back, pattern.options.ignoreCase);
        case is<Group>:
            if (atom.capture !== 0) {
                work.push(new EndGroup(atom.capture, work.at));
            }
            work.push(new Enter(atom.first, back));
            return true;
        case is<Assertion>:
            const end = new EndLook(work.depth(), work.at, atom.negative);
            if (atom.negative) {
                work.save();
            }
            work.push(end);
            work.push(new Enter(atom.first, atom.behind));
            return true;
        default: {
            const at = back ? text.previous(work.at) : work.at;
            if (at === null) {
                return false;
            }
            const c = text.code(at);
            if (c === null) {
                return false;
            }
            work.at = back ? at : (text.next(at) ?? at);
            switch (atom) {
                case is<Dot>:
                    return pattern.options.dotAll || !line(c);
                case is<CharacterClass>:
                    return inClass(atom, pattern.members, c, pattern.options.ignoreCase);
                case is<Range>:
                    return accepts(atom, c, pattern.options.ignoreCase);
                case is<Predicate>:
                    return accepts(atom, c, pattern.options.ignoreCase);
            }
        }
    }
}

// The grammar has no machine-word bound on an exact repetition count.
function increment(value: string): string {
    let end = lastPosition(value);
    let zeros = "";
    while (true) {
        const last = value.previous(end);
        if (last === null) {
            return "1" + zeros;
        }
        const digit = value.code(last) ?? 0;
        if (digit !== char("9").code) {
            return slice(value, start(value), last) + (fromCode(digit + 1) ?? "") + zeros;
        }
        end = last;
        zeros += "0";
    }
}

function offset(pattern: Pattern, term: Sequence): uint32 {
    if (term.back) {
        return pattern.choices[term.choice].terms.len() - 1 - term.offset;
    }
    return term.offset;
}

function repeat(pattern: Pattern, work: mut<Work>, step: Iteration): boolean {
    const sequence = step.term;
    const rule: borrow<Repeat | null> = pattern.choices[sequence.choice].terms[offset(pattern, sequence)].repeat;
    if (rule === null) {
        throw new Error("Missing repetition");
    }
    const prior = step.previous;
    if (prior !== null && prior.compare(work.at) === 0) {
        return false;
    }
    const limit = rule.high;
    if (limit !== null && step.count === limit) {
        return true;
    }
    const optional =
        step.count.byteCount() > rule.low.byteCount() ||
        (step.count.byteCount() === rule.low.byteCount() && compare(step.count, rule.low) >= 0);
    const attempt = new Attempt(sequence, step.count, optional);
    if (optional && rule.lazy) {
        work.later(attempt);
    } else {
        if (optional) {
            work.save();
        }
        work.push(attempt);
    }
    return true;
}

function step(text: string, pattern: Pattern, work: mut<Work>, action: Action): boolean {
    switch (action) {
        case is<Enter>: {
            const other = pattern.choices[action.choice].next;
            if (other !== null) {
                work.later(new Enter(other, action.back));
            }
            work.push(new Sequence(action.choice, 0, action.back));
            return true;
        }
        case is<Sequence>: {
            const choices: borrow<Alternative> = pattern.choices[action.choice];
            if (action.offset === choices.terms.len()) {
                return true;
            }
            const term: borrow<Term> = choices.terms[offset(pattern, action)];
            work.push(new Sequence(action.choice, action.offset + 1, action.back));
            if (term.repeat === null) {
                return consume(text, pattern, term.atom, work, action.back);
            }
            return repeat(pattern, work, new Iteration(action, "0", null));
        }
        case is<Iteration>:
            return repeat(pattern, work, action);
        case is<Attempt>: {
            const sequence = action.term;
            const term: borrow<Term> = pattern.choices[sequence.choice].terms[offset(pattern, sequence)];
            for (let i = term.first; i < term.limit; i += 1) {
                work.put(i, null);
            }
            work.push(new Iteration(sequence, increment(action.count), action.optional ? work.at : null));
            return consume(text, pattern, term.atom, work, sequence.back);
        }
        case is<EndGroup>: {
            const forward = action.start.compare(work.at) <= 0;
            const span = forward ? new Span(action.start, work.at) : new Span(work.at, action.start);
            work.put(action.capture, span);
            return true;
        }
        case is<EndLook>:
            work.commit(action.depth);
            work.at = action.start;
            return !action.negative;
    }
}

export function run(text: string, pattern: Pattern, work: mut<Work>): boolean {
    const start = work.at;
    work.push(new Enter(0, false));
    while (true) {
        const action = work.pop();
        if (action === null) {
            work.put(0, new Span(start, work.at));
            return true;
        }
        if (!step(text, pattern, work, action) && !work.retry()) {
            return false;
        }
    }
}
