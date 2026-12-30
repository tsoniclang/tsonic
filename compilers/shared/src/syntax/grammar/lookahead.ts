import type { mut, uint32 } from "../../platform/core.js";
import { keyword, reserved, word } from "./grammar.js";
import type { Scanner } from "../tokens/scan.js";
import { Skim } from "./skim.js";
import {
    tokenArrow,
    tokenAssign,
    tokenBooleanType,
    tokenColon,
    tokenComma,
    tokenEnd,
    tokenGreater,
    tokenLBrace,
    tokenLBracket,
    tokenLess,
    tokenLParen,
    tokenQuestion,
    tokenRBrace,
    tokenRBracket,
    tokenRParen,
    tokenSemicolon,
    tokenSlash,
    tokenSlashAssign,
    tokenSpread,
    tokenTemplate,
    tokenWord,
    type Terminal,
} from "../tokens/terminals.js";

// Whether the parts of a value begin here, as in `{ name }` and `[first]`.
export function beginsParts(kind: Terminal): boolean {
    return kind.same(tokenLBrace) || kind.same(tokenLBracket);
}

// Goes behind the parts of an input. Null if these brackets can also be a value. No value has a default, and no part has another
// token without one, so each token is read once.
function passParts(scanner: mut<Scanner>): boolean | null {
    let depth: uint32 = 0;
    while (true) {
        const kind = scanner.kind();
        if (beginsParts(kind)) {
            depth += 1;
        } else if (kind.same(tokenRBrace) || kind.same(tokenRBracket)) {
            depth -= 1;
        } else if (kind.same(tokenAssign)) {
            return true;
        } else if (!word(kind) && !kind.same(tokenComma) && !kind.same(tokenColon) && !kind.same(tokenSpread)) {
            return false;
        }
        if (!scanner.preview()) {
            return false;
        }
        if (depth === 0) {
            return null;
        }
    }
}

// Goes behind the brackets that begin here.
function passBrackets(scanner: mut<Scanner>): boolean {
    let skim = new Skim(true);
    let depth: uint32 = 0;
    while (true) {
        const kind = scanner.kind();
        if (kind.same(tokenEnd)) {
            return false;
        }
        if (kind.same(tokenLParen) || beginsParts(kind)) {
            depth += 1;
        }
        if (kind.same(tokenRParen) || kind.same(tokenRBracket) || kind.same(tokenRBrace)) {
            depth -= 1;
        }
        skim.pass(scanner);
        if (!scanner.preview()) {
            return false;
        }
        if (depth === 0) {
            return true;
        }
    }
}

// Whether `[a, b] = ` or `({ a, b } = ` begins here.
export function assignsParts(scanner: mut<Scanner>): boolean {
    const group = scanner.kind().same(tokenLParen);
    if (!group && !scanner.kind().same(tokenLBracket)) {
        return false;
    }
    const saved = scanner.bookmark();
    const begins = !group || (scanner.preview() && scanner.kind().same(tokenLBrace));
    const answer = begins && passBrackets(scanner) && scanner.kind().same(tokenAssign);
    scanner.restore(saved);
    return answer;
}

// Whether `name:` begins here.
export function beginsLabel(scanner: mut<Scanner>): boolean {
    if (!word(scanner.kind()) || reserved(scanner)) {
        return false;
    }
    const next = scanner.followingWord();
    return next !== null && next.terminal.same(tokenColon);
}

// Whether `const item of` begins here, with a name or with parts.
export function beginsVisit(scanner: mut<Scanner>): boolean {
    if (!keyword(scanner, "const") && !keyword(scanner, "let")) {
        return false;
    }
    const saved = scanner.bookmark();
    let answer = scanner.preview();
    if (answer) {
        if (beginsParts(scanner.kind())) {
            answer = passBrackets(scanner);
        } else {
            answer = word(scanner.kind()) && scanner.preview();
        }
    }
    answer = answer && keyword(scanner, "of");
    scanner.restore(saved);
    return answer;
}

// A colon after a single parenthesized name leaves the question open.
// In a conditional the colon can introduce the alternative.
function parameterHead(scanner: mut<Scanner>): boolean | null {
    if (!scanner.preview()) {
        return false;
    }
    if (scanner.kind().same(tokenRParen)) {
        return true;
    }
    while (!scanner.kind().same(tokenRParen)) {
        if (beginsParts(scanner.kind())) {
            const answer = passParts(scanner);
            if (answer !== null) {
                return answer;
            }
        } else {
            if (!scanner.kind().same(tokenWord) && !scanner.kind().same(tokenBooleanType)) {
                return false;
            }
            if (!scanner.preview()) {
                return false;
            }
        }
        if (scanner.kind().same(tokenColon)) {
            return true;
        }
        if (!scanner.kind().same(tokenComma)) {
            break;
        }
        if (!scanner.preview()) {
            return false;
        }
    }
    if (!scanner.kind().same(tokenRParen) || !scanner.preview()) {
        return false;
    }
    if (scanner.kind().same(tokenArrow)) {
        return !scanner.lineBefore();
    }
    if (scanner.kind().same(tokenColon)) {
        return null;
    }
    return false;
}

export function beginsArrow(scanner: mut<Scanner>): boolean {
    const saved = scanner.bookmark();
    const answer = parameterHead(scanner);
    scanner.restore(saved);
    return answer ?? true;
}

export function arrowBeforeAlternative(scanner: mut<Scanner>): boolean {
    const saved = scanner.bookmark();
    const answer = parameterHead(scanner) ?? returnBeforeAlternative(scanner);
    scanner.restore(saved);
    return answer;
}

// Whether `async` stands before an arrow here. Otherwise it is a name. `alternative` is true if a colon can end the expression.
export function beginsAsync(scanner: mut<Scanner>, alternative: boolean): boolean {
    const saved = scanner.bookmark();
    const answer = scanner.preview() && !scanner.lineBefore() && asyncHead(scanner, alternative);
    scanner.restore(saved);
    return answer;
}

function asyncHead(scanner: mut<Scanner>, alternative: boolean): boolean {
    if (word(scanner.kind())) {
        return scanner.preview() && scanner.kind().same(tokenArrow) && !scanner.lineBefore();
    }
    if (!scanner.kind().same(tokenLParen)) {
        return false;
    }
    const saved = scanner.bookmark();
    const empty = scanner.preview() && scanner.kind().same(tokenRParen);
    let head: boolean | null = null;
    if (empty) {
        // A call without arguments begins in the same way.
        if (!scanner.preview()) {
            return false;
        }
        if (scanner.kind().same(tokenArrow)) {
            return !scanner.lineBefore();
        }
        if (!scanner.kind().same(tokenColon)) {
            return false;
        }
    } else {
        scanner.restore(saved);
        head = parameterHead(scanner);
    }
    return head ?? (!alternative || returnBeforeAlternative(scanner));
}

// Whether the type after `new` has an extent, as in `new uint8[4]()`.
export function arrayTarget(scanner: mut<Scanner>): boolean {
    const saved = scanner.bookmark();
    const answer = sized(scanner);
    scanner.restore(saved);
    return answer;
}

function sized(scanner: mut<Scanner>): boolean {
    const group = scanner.kind().same(tokenLParen);
    if (!group && !word(scanner.kind())) {
        return false;
    }
    if (!group && !scanner.preview()) {
        return false;
    }
    if (group || (scanner.kind().same(tokenLess) && !scanner.lineBefore())) {
        let depth: uint32 = 0;
        while (true) {
            const kind = scanner.kind();
            if (
                kind.same(tokenEnd) ||
                kind.same(tokenSemicolon) ||
                kind.same(tokenSlash) ||
                kind.same(tokenSlashAssign) ||
                kind.same(tokenTemplate)
            ) {
                return false;
            }
            if (kind.same(tokenLParen) || kind.same(tokenLess) || kind.same(tokenLBracket) || kind.same(tokenLBrace)) {
                depth += 1;
            }
            if (
                kind.same(tokenRParen) ||
                kind.same(tokenGreater) ||
                kind.same(tokenRBracket) ||
                kind.same(tokenRBrace)
            ) {
                depth -= 1;
            }
            if (!scanner.preview()) {
                return false;
            }
            if (depth === 0) {
                break;
            }
        }
    }
    return scanner.kind().same(tokenLBracket) && !scanner.lineBefore();
}

function parameters(head: Terminal | null): boolean {
    return head !== null && (head.same(tokenRParen) || head.same(tokenColon) || head.same(tokenComma));
}

function tokenInHead(scanner: Scanner, head: Terminal | null): Terminal | null {
    if (head === null) {
        return null;
    }
    const next = scanner.kind();
    if (head.same(tokenLParen)) {
        if (next.same(tokenRParen) || next.same(tokenBooleanType)) {
            return next;
        }
        if (next.same(tokenWord) && !scanner.wordIs("null")) {
            return next;
        }
        return null;
    }
    if (head.same(tokenWord) || head.same(tokenBooleanType)) {
        if (next.same(tokenRParen)) {
            return head;
        }
        return next.same(tokenColon) || next.same(tokenComma) ? next : null;
    }
    return head;
}

// An arrow inside a result annotation can be part of a function type.
// Only a body followed by the unmatched colon establishes the outer arrow.
function returnBeforeAlternative(scanner: mut<Scanner>): boolean {
    let skim = new Skim(true);
    let depth: uint32 = 0;
    let angles: uint32 = 0;
    let comma = false;
    let questions: uint32 = 0;
    let tests: uint32 = 0;
    let body = false;
    let head: Terminal | null = null;
    while (scanner.preview()) {
        skim.pass(scanner);
        const kind = scanner.kind();
        if (kind.same(tokenEnd)) {
            return false;
        }
        if (depth === 1) {
            head = tokenInHead(scanner, head);
        }
        if (kind.same(tokenLParen) || kind.same(tokenLBracket) || kind.same(tokenLBrace)) {
            if (depth === 0) {
                head = kind.same(tokenLParen) ? kind : null;
            }
            depth += 1;
        } else if (kind.same(tokenRParen) || kind.same(tokenRBracket) || kind.same(tokenRBrace)) {
            if (depth === 0) {
                return false;
            }
            depth -= 1;
        } else if (depth === 0) {
            if (kind.same(tokenSemicolon) || (kind.same(tokenComma) && angles === 0)) {
                return false;
            }
            if (kind.same(tokenComma)) {
                comma = true;
            }
            if (!body && angles === 0 && keyword(scanner, "extends")) {
                tests += 1;
            }
            if (angles === 0 && kind.same(tokenColon) && questions === 0 && (comma || (!body && parameters(head)))) {
                return false;
            }
            if (!body && angles === 0 && kind.same(tokenQuestion)) {
                if (tests === 0) {
                    return false;
                }
                tests -= 1;
            }
            if (kind.same(tokenLess)) {
                angles += 1;
            }
            if (kind.same(tokenGreater) && angles !== 0) {
                angles -= 1;
                if (angles === 0) {
                    comma = false;
                }
            }
            if (kind.same(tokenArrow) && head === null && angles === 0) {
                body = true;
            }
            if (angles === 0 && kind.same(tokenQuestion)) {
                questions += 1;
            }
            if (angles === 0 && kind.same(tokenColon) && !parameters(head)) {
                if (questions === 0) {
                    return body;
                }
                questions -= 1;
            }
            head = null;
        }
    }
    return false;
}
