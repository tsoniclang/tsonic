import type { ReadExpression } from "../grammar/types.js";
import { issueSYN05 } from "../../diagnostics/codes.js";
import { chargeStatement } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { Child } from "../nodes/children.js";
import { Children, type Completions } from "../events/events.js";
import { binding, failure, reserved, word } from "../grammar/grammar.js";
import { memberNameRole, valueNameRole } from "../tokens/leaves.js";
import { beginsParts } from "../grammar/lookahead.js";
import { GapPart, Part, PartName, Parts, RestPart } from "../nodes/parts.js";
import type { Scanner } from "../tokens/scan.js";
import {
    tokenAssign,
    tokenColon,
    tokenComma,
    tokenLBrace,
    tokenName,
    tokenRBrace,
    tokenRBracket,
    tokenSpread,
} from "../tokens/terminals.js";

// Reads a whole expression with its blocks. The grammar of statements supplies it.

class PartsReader {
    private scanner: mut<Scanner, scanner>;
    private events: mut<Completions, events>;
    private reports: mut<Reports, reports>;
    // An assignment has places where a declaration has new names.
    private readonly writes: boolean;

    constructor(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>, writes: boolean) {
        this.scanner = scanner;
        this.events = events;
        this.reports = reports;
        this.writes = writes;
    }

    private next(this: mut<PartsReader>): boolean {
        return this.scanner.scan(this.reports);
    }

    // There is one part at least. The caller has counted the node of the whole.
    whole(this: mut<PartsReader>, depth: uint32, read: ReadExpression): boolean {
        const first = this.events.count();
        const start = this.scanner.start();
        const named = this.scanner.kind().same(tokenLBrace);
        const closer = named ? tokenRBrace : tokenRBracket;
        if (!this.reports.checkDepth(chargeStatement, depth, this.scanner.span()) || !this.next()) {
            return false;
        }
        while (true) {
            const last = this.scanner.kind().same(tokenSpread);
            if (
                !(last
                    ? this.rest(depth + 1, read)
                    : named
                      ? this.field(depth + 1, read)
                      : this.position(depth + 1, read))
            ) {
                return false;
            }
            if (this.scanner.kind().same(closer)) {
                break;
            }
            if (last || !this.scanner.kind().same(tokenComma)) {
                return failure(this.scanner, this.reports, tokenName(closer), "Parts");
            }
            if (!this.next()) {
                return false;
            }
            if (this.scanner.kind().same(closer)) {
                break;
            }
        }
        const data = new Parts(named, new Children(this.events, first).from(0));
        this.events.close(move(data), this.scanner.range(start, this.scanner.end()), first);
        return this.next();
    }

    private field(this: mut<PartsReader>, depth: uint32, read: ReadExpression): boolean {
        if (!word(this.scanner.kind())) {
            return failure(this.scanner, this.reports, "BindingName", "Parts");
        }
        const first = this.events.count();
        const name = this.scanner.span();
        if (!this.reports.admitNodes(chargeStatement, 2, name)) {
            return false;
        }
        this.events.text(memberNameRole, name, this.scanner.decodedName());
        const following = this.scanner.followingWord();
        if (following !== null && following.terminal.same(tokenColon)) {
            if (!this.next() || !this.next() || !this.target(depth, read)) {
                return false;
            }
        } else if (!(this.writes ? this.sameName() : this.newName())) {
            return false;
        }
        const other = this.other(depth, read);
        if (other === null) {
            return false;
        }
        const parts = new Children(this.events, first);
        const data = new Part(parts.at(0), parts.at(1), other ? parts.at(2) : null);
        this.close(move(data), name.start(), first);
        return true;
    }

    private position(this: mut<PartsReader>, depth: uint32, read: ReadExpression): boolean {
        const first = this.events.count();
        const start = this.scanner.start();
        if (!this.reports.admitNodes(chargeStatement, 1, this.scanner.span())) {
            return false;
        }
        if (this.scanner.kind().same(tokenComma)) {
            this.events.leaf(new GapPart(), this.scanner.span());
            return true;
        }
        if (!this.target(depth, read)) {
            return false;
        }
        const other = this.other(depth, read);
        if (other === null) {
            return false;
        }
        const parts = new Children(this.events, first);
        const data = new Part(null, parts.at(0), other ? parts.at(1) : null);
        this.close(move(data), start, first);
        return true;
    }

    // The rest is a single name or place.
    private rest(this: mut<PartsReader>, depth: uint32, read: ReadExpression): boolean {
        const first = this.events.count();
        const start = this.scanner.start();
        if (!this.reports.admitNodes(chargeStatement, 1, this.scanner.span()) || !this.next()) {
            return false;
        }
        if (beginsParts(this.scanner.kind())) {
            return failure(this.scanner, this.reports, "BindingName", "Parts");
        }
        if (!this.target(depth, read)) {
            return false;
        }
        this.close(new RestPart(new Child(1)), start, first);
        return true;
    }

    private target(this: mut<PartsReader>, depth: uint32, read: ReadExpression): boolean {
        if (beginsParts(this.scanner.kind())) {
            return this.reports.admitNodes(chargeStatement, 1, this.scanner.span()) && this.whole(depth, read);
        }
        return this.writes ? read(this.scanner, this.events, this.reports, depth) : this.newName();
    }

    // Whether there is a default. Null after a finding.
    private other(this: mut<PartsReader>, depth: uint32, read: ReadExpression): boolean | null {
        if (!this.scanner.kind().same(tokenAssign)) {
            return false;
        }
        return this.next() && read(this.scanner, this.events, this.reports, depth) ? true : null;
    }

    private newName(this: mut<PartsReader>): boolean {
        const first = this.events.count();
        const name = this.scanner.span();
        if (!this.reports.admitNodes(chargeStatement, 2, name) || !binding(this.scanner, this.events, this.reports)) {
            return false;
        }
        this.events.close(new PartName(new Child(1)), name, first);
        return true;
    }

    // `{ name }` in an assignment writes to the place with this name.
    private sameName(this: mut<PartsReader>): boolean {
        const name = this.scanner.span();
        if (reserved(this.scanner)) {
            this.reports.report(Finding.expectedName(issueSYN05, name, null, "BindingName", this.scanner.spelling()));
            return false;
        }
        if (!this.reports.admitNodes(chargeStatement, 1, name)) {
            return false;
        }
        this.events.text(valueNameRole, name, this.scanner.decodedName());
        return this.next();
    }

    private close(this: mut<PartsReader>, data: owned<Part | RestPart>, start: uint32, first: uint32): void {
        const end = this.events.lastEnd();
        this.events.close(move(data), this.scanner.range(start, end), first);
    }
}

// The parts of a declaration, an input or the item of a loop.
export function readParts(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
    read: ReadExpression,
): boolean {
    let reader = new PartsReader(scanner, events, reports, false);
    return reader.whole(depth, read);
}

// The places on the left of an assignment.
export function readPlaces(
    scanner: mut<Scanner>,
    events: mut<Completions>,
    reports: mut<Reports>,
    depth: uint32,
    read: ReadExpression,
): boolean {
    let reader = new PartsReader(scanner, events, reports, true);
    return reader.whole(depth, read);
}
