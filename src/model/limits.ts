import { Error, invalidRange, isUint32, type mut, type uint32 } from "../platform/core.js";
import { type ByteWidth, requestWidth } from "../platform/input.js";
import type { ModuleKey } from "./project.js";
import { fits } from "./range.js";
import type { Span } from "./span.js";

export type Dimension = "modules" | "bytes" | "nodes" | "diagnostics" | "depth" | "work" | "instances"
    | "evaluationSteps" | "evaluationFrames" | "evaluationBytes";

export type LexicalCode = "SYN01" | "SYN02" | "SYN07" | "SYN08" | "SYN09" | "SYN10";

export type LinkCode = "LINK01" | "LINK02" | "LINK03" | "LINK04" | "LINK05" | "LINK06";

export type SourceCode =
    | LexicalCode
    | "SYN03"
    | "SYN04"
    | "SYN05"
    | "SYN06"
    | "BIND01"
    | "BIND02"
    | "BIND03"
    | "BIND04"
    | "BIND05"
    | LinkCode
    | "SIG01"
    | "SIG02"
    | "SIG03"
    | "SIG04"
    | "SIG05"
    | "SIG06"
    | "SIG07"
    | "SIG08"
    | "SIG09"
    | "SIG10"
    | "KIND01"
    | "KIND02"
    | "KIND03"
    | "BOUND01"
    | "OP01"
    | "OP02"
    | "OP03"
    | "IMPL01"
    | "IMPL02"
    | "CAP01"
    | "CAP02"
    | "CAP03"
    | "CAP04"
    | "LOCAL01"
    | "LOCAL02"
    | "LOCAL03"
    | "FIELD01"
    | "FIELD02"
    | "FIELD03"
    | "FIELD04"
    | "FIELD05"
    | "FIELD06"
    | "ENTRY01"
    | "ENTRY02"
    | "ENTRY03"
    | "ENTRY04"
    | "ENTRY05"
    | "BODY01"
    | "BODY02"
    | "BODY03"
    | "BODY04"
    | "BODY05"
    | "ARROW01"
    | "ARROW02"
    | "EXTERNAL01"
    | "EXTERNAL02"
    | "UNSAFE01"
    | "UNSAFE02"
    | "UNSAFE03"
    | "RESOURCE01"
    | "LOCK01"
    | "LOCK02"
    | "SUSPEND01"
    | "SUSPEND02"
    | "SUSPEND03"
    | "SEND01"
    | "LOOP01"
    | "LOOP02"
    | "CONST01"
    | "CONST02"
    | "CONST03"
    | "CONST04"
    | "CALL01"
    | "CALL02"
    | "CALL03"
    | "CALL04"
    | "CALL05"
    | "CALL06"
    | "ACCESS01"
    | "ACCESS02"
    | "ACCESS03"
    | "MOVE01"
    | "MOVE02"
    | "INDEX01"
    | "INDEX02"
    | "ORIGIN01"
    | "ORIGIN02"
    | "LOAN01"
    | "LOAN02"
    | "DROP01"
    | "DROP02"
    | "DROP03"
    | "FINISH01"
    | "FINISH02"
    | "FINISH03"
    | "CLOSE01"
    | "NUM01"
    | "NUM02"
    | "NUM03"
    | "NUM04";

export type SyntaxCharge = "interface" | "class" | "decorator" | "link" | "module" | "function" | "parameter" | "type" | "alias" | "expression" | "statement";
export type SemanticCharge = "specialization" | "conformance" | "flow" | "access" | "storage" | "constant" | "literal" | "candidate" | "resolution" | "binding" | "dependency" | "headers" | "alternatives" | "ordering" | "bodies"
    | "selection" | "publication" | "substitution" | "relation";
type Operation = "inventory" | "decode" | SyntaxCharge | SemanticCharge | SourceCode;

export class ChargeSite {
    readonly #key: ModuleKey | null;
    readonly #span: Span | null;
    readonly #operation: Operation;
    readonly #request: ChargeSite | null;

    constructor(
        key: ModuleKey | null,
        span: Span | null,
        operation: Operation,
        request: ChargeSite | null,
    ) {
        if (operation === "inventory") {
            if (key !== null || span !== null) invalidRange("Inventory charge site requires no key or span");
        } else if (operation === "decode") {
            if (key === null || span !== null) invalidRange("Decode charge site requires a key and no span");
        } else if (key === null || span === null || key.compare(span.key()) !== 0) {
            invalidRange("Charge site requires a key and span");
        }
        this.#key = key;
        this.#span = span;
        this.#operation = operation;
        this.#request = request;
    }

    key(): ModuleKey | null {
        return this.#key;
    }

    span(): Span | null {
        return this.#span;
    }

    request(): ChargeSite | null { return this.#request; }

    operation(): Operation {
        return this.#operation;
    }
}

export class LimitIssue {
    readonly #kind: "budget" | "capacity";
    readonly #dimension: Dimension;
    readonly #used: uint32;
    readonly #requested: ByteWidth;
    readonly #ceiling: uint32;
    readonly #site: ChargeSite;

    constructor(
        kind: "budget" | "capacity",
        dimension: Dimension,
        used: uint32,
        requested: ByteWidth,
        ceiling: uint32,
        site: ChargeSite,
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
        return this.#site;
    }
}

export class Counter {
    readonly #dimension: Dimension;
    readonly #ceiling: uint32;
    #used: uint32;
    #issue: LimitIssue | null;

    constructor(dimension: Dimension, ceiling: uint32) {
        if (!isUint32(ceiling)) invalidRange("Invalid counter ceiling");
        this.#dimension = dimension;
        this.#ceiling = ceiling;
        this.#used = 0;
        this.#issue = null;
    }

    used(): uint32 {
        return this.#used;
    }

    remaining(): uint32 {
        return this.#ceiling - this.#used;
    }

    rewind(this: mut<Counter>, count: uint32): void {
        if ((this.#dimension !== "nodes" && this.#dimension !== "diagnostics")
            || this.stopped() || !isUint32(count) || count > this.#used) throw new Error("Invalid trial prefix");
        this.#used = count;
    }

    stopped(): boolean {
        return this.#issue !== null;
    }

    issue(): LimitIssue {
        const issue = this.#issue;
        if (issue === null) invalidRange("No limit issue recorded");
        return issue;
    }

    private debit(this: mut<Counter>, request: uint32): boolean {
        if (!isUint32(request)) invalidRange("Invalid counter request");
        if (!fits(this.#used, request, this.#ceiling)) return false;
        this.#used += request;
        return true;
    }

    private refuse(this: mut<Counter>, request: uint32, site: ChargeSite): boolean {
        this.#issue = new LimitIssue("budget", this.#dimension, this.#used, requestWidth(request), this.#ceiling, site);
        return false;
    }

    admit(this: mut<Counter>, request: uint32, site: ChargeSite): boolean {
        if (this.#issue !== null) return false;
        return this.debit(request) || this.refuse(request, site);
    }

    admitAt(this: mut<Counter>, request: uint32, operation: SyntaxCharge | SemanticCharge | SourceCode, span: Span): boolean {
        if (this.#issue !== null) return false;
        return this.debit(request) || this.refuse(request, new ChargeSite(span.key(), span, operation, null));
    }

    capacity(this: mut<Counter>, request: uint32, site: ChargeSite): boolean {
        if (this.#issue !== null) return false;
        if (!isUint32(request)) invalidRange("Invalid counter request");
        this.#issue = new LimitIssue("capacity", this.#dimension, this.#used, requestWidth(request), this.#ceiling, site);
        return false;
    }
}
