import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Reports } from "../../diagnostics/reports.js";
import { move, type mut, type uint32 } from "../../platform/core.js";
import { Children, type Completions } from "../events/events.js";
import { stepping } from "../tokens/assignment.js";
import { failure, keyword, reserved } from "./grammar.js";
import type { Scanner } from "../tokens/scan.js";
import {
    type Terminal,
    tokenBooleanType,
    tokenDot,
    tokenEnd,
    tokenFloat,
    tokenInteger,
    tokenLBrace,
    tokenLParen,
    tokenOther,
    tokenRBrace,
    tokenRBracket,
    tokenRParen,
    tokenSlash,
    tokenSlashAssign,
    tokenString,
    tokenTemplate,
    tokenWord,
} from "../tokens/terminals.js";

import { Block } from "../nodes/statement.js";

const plainHead: uint32 = 0;
// A statement follows the `)` of `if`, `while` and `for`.
const statementHead: uint32 = 1;

// Goes over source without a tree, and knows from the token in front of a place whether a pattern can begin there.
export class Skim {
    private begins: boolean;
    // Behind a dot every word is a name.
    private pointed: boolean;
    // What the next `(` belongs to, and for each open one what it belonged to.
    private head: uint32;
    private heads: Uint32Vector;

    constructor(begins: boolean) {
        this.begins = begins;
        this.pointed = false;
        this.head = plainHead;
        this.heads = new Uint32Vector(0xffff_ffff);
    }

    // Notes the current token. A pattern or a template that begins with it is passed as a whole.
    pass(this: mut<Skim>, scanner: mut<Scanner>): void {
        const kind: Terminal = scanner.kind();
        if (kind.same(tokenTemplate)) {
            this.template(scanner);
            this.begins = false;
        } else if (this.begins && (kind.same(tokenSlash) || kind.same(tokenSlashAssign)) && scanner.passPattern()) {
            this.begins = false;
        } else {
            this.note(scanner, kind);
        }
    }

    private note(this: mut<Skim>, scanner: Scanner, kind: Terminal): void {
        const head = this.head;
        this.head = plainHead;
        if (kind.same(tokenLParen)) {
            this.heads.append(head);
        }
        if (kind.same(tokenRParen)) {
            this.begins = this.heads.count() !== 0 && this.heads.pop() === statementHead;
        } else if (kind.same(tokenWord)) {
            this.word(scanner);
        } else {
            this.begins =
                !kind.same(tokenInteger) &&
                !kind.same(tokenFloat) &&
                !kind.same(tokenString) &&
                !kind.same(tokenBooleanType) &&
                !kind.same(tokenRBracket) &&
                stepping(kind) === null &&
                !kind.same(tokenOther);
        }
        this.pointed = kind.same(tokenDot);
    }

    private word(this: mut<Skim>, scanner: Scanner): void {
        if (this.pointed) {
            this.begins = false;
            return;
        }
        if (keyword(scanner, "if") || keyword(scanner, "while") || keyword(scanner, "for")) {
            this.head = statementHead;
        }
        // Two names never follow each other, so the second one is the `of` of a loop.
        const loop = !this.begins && keyword(scanner, "of");
        this.begins =
            loop ||
            (scanner.decodedName() === null &&
                reserved(scanner) &&
                !keyword(scanner, "this") &&
                !keyword(scanner, "true") &&
                !keyword(scanner, "false") &&
                !keyword(scanner, "null") &&
                !keyword(scanner, "super"));
    }

    // For each expression around the place there is the number of its open braces.
    private template(this: mut<Skim>, scanner: mut<Scanner>): void {
        let braces = new Uint32Vector(0xffff_ffff);
        let text = true;
        while (true) {
            if (text) {
                if (scanner.passPiece()) {
                    braces.append(0);
                    this.begins = true;
                } else {
                    if (braces.count() === 0) {
                        return;
                    }
                    this.begins = false;
                }
            }
            scanner.preview();
            const kind = scanner.kind();
            text = kind.same(tokenTemplate);
            if (kind.same(tokenEnd)) {
                return;
            }
            if (kind.same(tokenRBrace)) {
                const open = braces.pop();
                if (open === 0) {
                    text = true;
                } else {
                    braces.append(open - 1);
                }
            } else if (kind.same(tokenLBrace)) {
                const open = braces.pop();
                braces.append(open + 1);
            }
            if (!text) {
                this.pass(scanner);
            }
        }
    }
}

// A body that does not count. It becomes a block without statements. False if it has no end.
export function passBlock(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean {
    const first = events.count();
    const start = scanner.start();
    let skim = new Skim(true);
    let open: uint32 = 1;
    while (true) {
        scanner.preview();
        const kind = scanner.kind();
        if (kind.same(tokenEnd)) {
            return failure(scanner, reports, "RBrace", "Block");
        }
        if (kind.same(tokenLBrace)) {
            open += 1;
        }
        if (kind.same(tokenRBrace)) {
            open -= 1;
        }
        if (open === 0) {
            break;
        }
        skim.pass(scanner);
    }
    const data = new Block(new Children(events, first).from(0));
    events.close(move(data), scanner.range(start, scanner.end()), first);
    return true;
}
