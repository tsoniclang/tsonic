import { move, Error, invalidRange, isUint32, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { type ByteWidth, requestWidth } from "../platform/input.js";
import { appendRow, createList, editRow, exchangeRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { ModuleKey } from "./project.js";
import { fits } from "./range.js";
import { readSpan, type Span } from "./span.js";

export type Dimension = "modules" | "bytes" | "nodes" | "diagnostics" | "depth" | "work" | "instances"
    | "evaluationSteps" | "evaluationFrames" | "evaluationBytes";

export type LexicalCode = "SYN01" | "SYN02" | "SYN07" | "SYN08" | "SYN09" | "SYN10";

export type LinkCode = "LINK01" | "LINK02" | "LINK03" | "LINK04" | "LINK05" | "LINK06";

export type EvaluationFailureCode = "CONST02" | "CONST03";
export type ReleaseCode = "DROP01" | "DROP02" | "DROP03" | "FINISH01" | "FINISH02" | "FINISH03" | "CLOSE01";
export type SuspensionCode = "SUSPEND01" | "SUSPEND02" | "SUSPEND03" | "SEND01";
export type ResourceCode = "RESOURCE01" | "LOCK01" | "LOCK02";
export type ExternalCode = "EXTERNAL01" | "EXTERNAL02" | "UNSAFE01" | "UNSAFE02" | "UNSAFE03";
export type ConstantCode = "CONST01" | EvaluationFailureCode | "CONST04";
export type SimpleCode = "ARROW01" | "LOOP01" | "NUM03" | LexicalCode | "ENTRY01" | "ENTRY03" | "ENTRY05" | "SIG01"
    | "SIG02" | "SIG05" | "SIG08" | "SIG09" | "SIG10";
export type OperatorCode = "OP01" | "OP02" | "OP03";
export type CapabilityCode = "CAP01" | "CAP02" | "CAP03" | "CAP04";
export type AccessCode = "ARROW02" | "ACCESS01" | "ACCESS02" | "ACCESS03" | "MOVE01" | "MOVE02" | "ORIGIN01"
    | "ORIGIN02" | "LOAN01" | "LOAN02";
export type LocalCode = "LOCAL01" | "LOCAL02" | "LOCAL03";
export type MemberCode = "CALL06" | "BOUND01" | "IMPL01" | "IMPL02" | "SIG07" | "SIG06" | "FIELD01" | "FIELD02"
    | "FIELD03" | "FIELD04" | "FIELD05" | "FIELD06";
export type BoundCode = "NUM04" | "INDEX01";
export type MismatchCode = "INDEX02" | "NUM01" | "NUM02" | "BODY02" | "BODY03" | "BODY04" | "CALL01" | "CALL03";

export type SourceCode =
    | SimpleCode | LinkCode | OperatorCode | CapabilityCode | AccessCode | LocalCode | MemberCode
    | BoundCode | MismatchCode | ReleaseCode | SuspensionCode | ResourceCode | ExternalCode | ConstantCode
    | "SYN03" | "SYN04" | "SYN05" | "SYN06"
    | "BIND01" | "BIND02" | "BIND03" | "BIND04" | "BIND05"
    | "SIG03" | "SIG04" | "KIND01" | "KIND02" | "KIND03"
    | "ENTRY02" | "ENTRY04" | "BODY01" | "BODY05" | "LOOP02" | "CALL02" | "CALL04" | "CALL05";

export type SyntaxCharge = "interface" | "class" | "decorator" | "link" | "module" | "function" | "parameter" | "type" | "alias" | "expression" | "statement";
export type PassCharge = "binding" | "headers" | "bodies" | "publication";
export type SemanticCharge = PassCharge | "specialization" | "conformance" | "flow" | "access" | "storage" | "constant"
    | "literal" | "candidate" | "resolution" | "dependency" | "alternatives" | "ordering"
    | "selection" | "substitution" | "relation";
type Operation = "inventory" | "decode" | SyntaxCharge | SemanticCharge | SourceCode;

export class EvaluationSite implements ImplicitlyCopyable {
    readonly span: Span;
    readonly depth: uint32;

    constructor(span: Span, depth: uint32) {
        this.span = span;
        this.depth = depth;
    }
}

export class TrailMark implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
}

export class EvaluationTrail {
    private frames: List<List<Span> | null>;

    constructor() {
        this.frames = createList<List<Span> | null>();
        appendRow<List<Span> | null>(this.frames, null);
    }

    suspend(this: mut<EvaluationTrail>): TrailMark {
        const mark = new TrailMark(rowCount(this.frames));
        appendRow<List<Span> | null>(this.frames, null);
        return mark;
    }

    resume(this: mut<EvaluationTrail>, mark: TrailMark): void {
        if (mark.position === 0 || mark.position !== rowCount(this.frames) - 1) throw new Error("Crossed request trail");
        popRow(this.frames);
    }

    // A child may overwrite only the suffix of its active request.
    induced(this: mut<EvaluationTrail>, span: Span, parent: EvaluationSite): EvaluationSite {
        const active = rowCount(this.frames) - 1;
        if (rowAt(this.frames, active) === null) replaceRow<List<Span> | null>(this.frames, active, createList<Span>());
        let rows: mut<List<Span> | null> = editRow(this.frames, active);
        if (rows === null) throw new Error("Missing active trail");
        if (parent.depth === rowCount(rows)) appendRow(rows, parent.span);
        else replaceRow(rows, parent.depth, parent.span);
        return new EvaluationSite(span, parent.depth + 1);
    }

    refuse(this: mut<EvaluationTrail>, site: EvaluationSite): Charge {
        if (site.depth === 0) return new Charge(site.span.key(), site.span, "constant", null, 0);
        const active = rowCount(this.frames) - 1;
        const rows = exchangeRow<List<Span> | null>(this.frames, active, null);
        return new Charge(site.span.key(), site.span, "constant", move(rows), site.depth);
    }
}

export class Charge {
    readonly key: ModuleKey | null;
    readonly span: Span | null;
    readonly operation: Operation;
    readonly requests: List<Span> | null;
    readonly depth: uint32;

    constructor(key: ModuleKey | null, span: Span | null, operation: Operation,
        requests: owned<List<Span> | null>, depth: uint32) {
        if (operation === "inventory") {
            if (key !== null || span !== null) invalidRange("Inventory charge site requires no key or span");
        } else if (operation === "decode") {
            if (key === null || span !== null) invalidRange("Decode charge site requires a key and no span");
        } else if (key === null || span === null || key.compare(span.key()) !== 0) {
            invalidRange("Charge site requires a key and span");
        }
        if (depth !== 0 && (operation !== "constant" || requests === null || depth > rowCount(requests))) {
            invalidRange("Invalid evaluation request depth");
        }
        this.key = key;
        this.span = span;
        this.operation = operation;
        this.requests = move(requests);
        this.depth = depth;
    }
}

export class ChargeSite {
    readonly #charge: borrow<Charge>;
    readonly #position: uint32;

    constructor(charge: Charge, position: uint32) {
        this.#charge = charge;
        this.#position = position;
    }

    key(): ModuleKey | null {
        if (this.#position === this.#charge.depth) return this.#charge.key;
        const span = this.span();
        if (span === null) invalidRange("Missing evaluation span");
        return span.key();
    }

    span(): Span | null {
        if (this.#position === this.#charge.depth) {
            const span = this.#charge.span;
            return span === null ? null : readSpan(span);
        }
        const rows: borrow<List<Span> | null> = this.#charge.requests;
        if (rows === null) invalidRange("Missing evaluation request");
        return readSpan(rowAt(rows, this.#position));
    }

    request(): ChargeSite | null {
        return this.#position === 0 ? null : new ChargeSite(this.#charge, this.#position - 1);
    }

    operation(): Operation { return this.#charge.operation; }
}

export class LimitIssue {
    readonly #kind: "budget" | "capacity";
    readonly #dimension: Dimension;
    readonly #used: uint32;
    readonly #requested: ByteWidth;
    readonly #ceiling: uint32;
    readonly #site: Charge;

    constructor(
        kind: "budget" | "capacity",
        dimension: Dimension,
        used: uint32,
        requested: ByteWidth,
        ceiling: uint32,
        site: owned<Charge>,
    ) {
        this.#kind = kind;
        this.#dimension = dimension;
        this.#used = used;
        this.#requested = requested;
        this.#ceiling = ceiling;
        this.#site = site;
    }

    kind(): "budget" | "capacity" {
        return this.#kind;
    }

    dimension(): Dimension {
        return this.#dimension;
    }

    used(): uint32 {
        return this.#used;
    }

    requested(): ByteWidth {
        return this.#requested;
    }

    ceiling(): uint32 {
        return this.#ceiling;
    }

    site(): ChargeSite {
        return new ChargeSite(this.#site, this.#site.depth);
    }
}

export class Counter {
    private readonly dimension: Dimension;
    private readonly ceiling: uint32;
    private consumed: uint32;
    private refusal: LimitIssue | null;

    constructor(dimension: Dimension, ceiling: uint32) {
        if (!isUint32(ceiling)) invalidRange("Invalid counter ceiling");
        this.dimension = dimension;
        this.ceiling = ceiling;
        this.consumed = 0;
        this.refusal = null;
    }

    used(): uint32 {
        return this.consumed;
    }

    remaining(): uint32 {
        return this.ceiling - this.consumed;
    }

    rewind(this: mut<Counter>, count: uint32): void {
        if ((this.dimension !== "nodes" && this.dimension !== "diagnostics")
            || this.stopped() || !isUint32(count) || count > this.consumed) throw new Error("Invalid trial prefix");
        this.consumed = count;
    }

    stopped(): boolean {
        return this.refusal !== null;
    }

    issue(this: owned<Counter>): LimitIssue {
        const issue = this.refusal;
        if (issue === null) invalidRange("No limit issue recorded");
        return issue;
    }

    private debit(this: mut<Counter>, request: uint32): boolean {
        if (!isUint32(request)) invalidRange("Invalid counter request");
        if (!fits(this.consumed, request, this.ceiling)) return false;
        this.consumed += request;
        return true;
    }

    private refuse(this: mut<Counter>, request: uint32, site: owned<Charge>): boolean {
        this.refusal = new LimitIssue("budget", this.dimension, this.consumed, requestWidth(request), this.ceiling, site);
        return false;
    }

    admit(this: mut<Counter>, request: uint32, site: owned<Charge>): boolean {
        if (this.refusal !== null) return false;
        return this.debit(request) || this.refuse(request, site);
    }

    admitEvaluation(this: mut<Counter>, request: uint32, site: EvaluationSite, trail: mut<EvaluationTrail>): boolean {
        if (this.refusal !== null) return false;
        return this.debit(request) || this.refuse(request, trail.refuse(site));
    }

    admitAt(this: mut<Counter>, request: uint32, operation: SyntaxCharge | SemanticCharge | SourceCode, span: Span): boolean {
        if (this.refusal !== null) return false;
        return this.debit(request) || this.refuse(request, new Charge(span.key(), span, operation, null, 0));
    }

    capacity(this: mut<Counter>, request: uint32, site: owned<Charge>): boolean {
        if (this.refusal !== null) return false;
        if (!isUint32(request)) invalidRange("Invalid counter request");
        this.refusal = new LimitIssue("capacity", this.dimension, this.consumed, requestWidth(request), this.ceiling, site);
        return false;
    }
}
