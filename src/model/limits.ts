import { budgetBytes, budgetDepth, budgetDiagnostics, budgetEvaluationBytes, budgetEvaluationFrames,
    budgetEvaluationSteps, budgetInstances, budgetModules, budgetNodes, budgetWork, chargeAccess, chargeAlias,
    chargeAlternatives, chargeBinding, chargeBodies, chargeCandidate, chargeClass, chargeConformance, chargeConstant,
    chargeDecode, chargeDecorator, chargeDependency, chargeExpression, chargeFlow, chargeFunction, chargeHeaders,
    chargeInterface, chargeInventory, chargeLink, chargeLiteral, chargeModule, chargeOrdering, chargeParameter,
    chargePublication, chargeRelation, chargeResolution, chargeSelection, chargeSpecialization, chargeStatement,
    chargeStorage, chargeSubstitution, chargeType, type Activity, type Budget } from "./charges.js";
import { projectLeft, projectRight, variantLeft, variantRight, type Variant } from "../platform/choice.js";
import type { DiagnosticCode } from "./codes.js";
import { move, Error, invalidRange, isUint32, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { type ByteWidth, requestWidth } from "../platform/input.js";
import { appendRow, createList, editRow, exchangeRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { ModuleKey } from "./project.js";
import { fits } from "./range.js";
import { readSpan, type Span } from "./span.js";

export type Dimension = "modules" | "bytes" | "nodes" | "diagnostics" | "depth" | "work" | "instances"
    | "evaluationSteps" | "evaluationFrames" | "evaluationBytes";

export type SourceCode = "SYN01" | "SYN02" | "SYN03" | "SYN04" | "SYN05" | "SYN06" | "SYN07" | "SYN08" | "SYN09"
    | "SYN10" | "BIND01" | "BIND02" | "BIND03" | "BIND04" | "SIG01" | "SIG02" | "SIG03" | "SIG04" | "ENTRY01"
    | "ENTRY02" | "ENTRY03" | "ENTRY04" | "ENTRY05" | "BODY01" | "BODY02" | "BODY03" | "BODY04" | "BODY05"
    | "LINK01" | "LINK02" | "LINK03" | "LINK04" | "LINK05" | "LINK06" | "CALL01" | "CALL02" | "CALL03" | "CALL04"
    | "NUM01" | "NUM02" | "NUM03" | "NUM04" | "BIND05" | "CALL05" | "SIG05" | "SIG06" | "FIELD01" | "FIELD02"
    | "FIELD03" | "FIELD04" | "FIELD05" | "FIELD06" | "SIG07" | "LOCAL01" | "LOCAL02" | "LOCAL03" | "SIG08"
    | "ACCESS01" | "ACCESS02" | "ACCESS03" | "CAP01" | "CAP02" | "CAP03" | "CAP04" | "SIG09" | "IMPL01" | "IMPL02"
    | "KIND01" | "KIND02" | "OP01" | "OP02" | "OP03" | "SIG10" | "BOUND01" | "CALL06" | "LOOP01" | "LOOP02"
    | "CONST01" | "CONST02" | "CONST03" | "CONST04" | "KIND03" | "MOVE01" | "MOVE02" | "INDEX01" | "INDEX02"
    | "ARROW01" | "ARROW02" | "ORIGIN01" | "ORIGIN02" | "LOAN01" | "LOAN02" | "EXTERNAL01" | "EXTERNAL02"
    | "UNSAFE01" | "UNSAFE02" | "UNSAFE03" | "RESOURCE01" | "LOCK01" | "LOCK02" | "DROP01" | "DROP02" | "DROP03"
    | "FINISH01" | "FINISH02" | "FINISH03" | "CLOSE01" | "SUSPEND01" | "SUSPEND02" | "SUSPEND03" | "SEND01";

export function codeName(code: DiagnosticCode): SourceCode {
    if (code.rank === 0) return "SYN01";
    if (code.rank === 1) return "SYN02";
    if (code.rank === 2) return "SYN03";
    if (code.rank === 3) return "SYN04";
    if (code.rank === 4) return "SYN05";
    if (code.rank === 5) return "SYN06";
    if (code.rank === 6) return "SYN07";
    if (code.rank === 7) return "SYN08";
    if (code.rank === 8) return "SYN09";
    if (code.rank === 9) return "SYN10";
    if (code.rank === 10) return "BIND01";
    if (code.rank === 11) return "BIND02";
    if (code.rank === 12) return "BIND03";
    if (code.rank === 13) return "BIND04";
    if (code.rank === 14) return "SIG01";
    if (code.rank === 15) return "SIG02";
    if (code.rank === 16) return "SIG03";
    if (code.rank === 17) return "SIG04";
    if (code.rank === 18) return "ENTRY01";
    if (code.rank === 19) return "ENTRY02";
    if (code.rank === 20) return "ENTRY03";
    if (code.rank === 21) return "ENTRY04";
    if (code.rank === 22) return "ENTRY05";
    if (code.rank === 23) return "BODY01";
    if (code.rank === 24) return "BODY02";
    if (code.rank === 25) return "BODY03";
    if (code.rank === 26) return "BODY04";
    if (code.rank === 27) return "BODY05";
    if (code.rank === 28) return "LINK01";
    if (code.rank === 29) return "LINK02";
    if (code.rank === 30) return "LINK03";
    if (code.rank === 31) return "LINK04";
    if (code.rank === 32) return "LINK05";
    if (code.rank === 33) return "LINK06";
    if (code.rank === 34) return "CALL01";
    if (code.rank === 35) return "CALL02";
    if (code.rank === 36) return "CALL03";
    if (code.rank === 37) return "CALL04";
    if (code.rank === 38) return "NUM01";
    if (code.rank === 39) return "NUM02";
    if (code.rank === 40) return "NUM03";
    if (code.rank === 41) return "NUM04";
    if (code.rank === 42) return "BIND05";
    if (code.rank === 43) return "CALL05";
    if (code.rank === 44) return "SIG05";
    if (code.rank === 45) return "SIG06";
    if (code.rank === 46) return "FIELD01";
    if (code.rank === 47) return "FIELD02";
    if (code.rank === 48) return "FIELD03";
    if (code.rank === 49) return "FIELD04";
    if (code.rank === 50) return "FIELD05";
    if (code.rank === 51) return "FIELD06";
    if (code.rank === 52) return "SIG07";
    if (code.rank === 53) return "LOCAL01";
    if (code.rank === 54) return "LOCAL02";
    if (code.rank === 55) return "LOCAL03";
    if (code.rank === 56) return "SIG08";
    if (code.rank === 57) return "ACCESS01";
    if (code.rank === 58) return "ACCESS02";
    if (code.rank === 59) return "ACCESS03";
    if (code.rank === 60) return "CAP01";
    if (code.rank === 61) return "CAP02";
    if (code.rank === 62) return "CAP03";
    if (code.rank === 63) return "CAP04";
    if (code.rank === 64) return "SIG09";
    if (code.rank === 65) return "IMPL01";
    if (code.rank === 66) return "IMPL02";
    if (code.rank === 67) return "KIND01";
    if (code.rank === 68) return "KIND02";
    if (code.rank === 69) return "OP01";
    if (code.rank === 70) return "OP02";
    if (code.rank === 71) return "OP03";
    if (code.rank === 72) return "SIG10";
    if (code.rank === 73) return "BOUND01";
    if (code.rank === 74) return "CALL06";
    if (code.rank === 75) return "LOOP01";
    if (code.rank === 76) return "LOOP02";
    if (code.rank === 77) return "CONST01";
    if (code.rank === 78) return "CONST02";
    if (code.rank === 79) return "CONST03";
    if (code.rank === 80) return "CONST04";
    if (code.rank === 81) return "KIND03";
    if (code.rank === 82) return "MOVE01";
    if (code.rank === 83) return "MOVE02";
    if (code.rank === 84) return "INDEX01";
    if (code.rank === 85) return "INDEX02";
    if (code.rank === 86) return "ARROW01";
    if (code.rank === 87) return "ARROW02";
    if (code.rank === 88) return "ORIGIN01";
    if (code.rank === 89) return "ORIGIN02";
    if (code.rank === 90) return "LOAN01";
    if (code.rank === 91) return "LOAN02";
    if (code.rank === 92) return "EXTERNAL01";
    if (code.rank === 93) return "EXTERNAL02";
    if (code.rank === 94) return "UNSAFE01";
    if (code.rank === 95) return "UNSAFE02";
    if (code.rank === 96) return "UNSAFE03";
    if (code.rank === 97) return "RESOURCE01";
    if (code.rank === 98) return "LOCK01";
    if (code.rank === 99) return "LOCK02";
    if (code.rank === 100) return "DROP01";
    if (code.rank === 101) return "DROP02";
    if (code.rank === 102) return "DROP03";
    if (code.rank === 103) return "FINISH01";
    if (code.rank === 104) return "FINISH02";
    if (code.rank === 105) return "FINISH03";
    if (code.rank === 106) return "CLOSE01";
    if (code.rank === 120) return "SUSPEND01";
    if (code.rank === 121) return "SUSPEND02";
    if (code.rank === 122) return "SUSPEND03";
    if (code.rank === 123) return "SEND01";
    throw new Error("Unknown diagnostic code");
}

type Operation = SourceCode | "inventory" | "decode" | "interface" | "class" | "decorator" | "link" | "module"
    | "function" | "parameter" | "type" | "alias" | "expression" | "statement" | "binding" | "headers" | "bodies"
    | "publication" | "specialization" | "conformance" | "flow" | "access" | "storage" | "constant" | "literal"
    | "candidate" | "resolution" | "dependency" | "alternatives" | "ordering" | "selection" | "substitution"
    | "relation";

export function dimensionName(key: Budget): Dimension {
    if (key.same(budgetModules)) return "modules";
    if (key.same(budgetBytes)) return "bytes";
    if (key.same(budgetNodes)) return "nodes";
    if (key.same(budgetDiagnostics)) return "diagnostics";
    if (key.same(budgetDepth)) return "depth";
    if (key.same(budgetWork)) return "work";
    if (key.same(budgetInstances)) return "instances";
    if (key.same(budgetEvaluationSteps)) return "evaluationSteps";
    if (key.same(budgetEvaluationFrames)) return "evaluationFrames";
    if (key.same(budgetEvaluationBytes)) return "evaluationBytes";
    throw new Error("Unknown budget");
}

function activityName(key: Activity): Operation {
    if (key.same(chargeInventory)) return "inventory";
    if (key.same(chargeDecode)) return "decode";
    if (key.same(chargeInterface.syntax)) return "interface";
    if (key.same(chargeClass.syntax)) return "class";
    if (key.same(chargeDecorator.syntax)) return "decorator";
    if (key.same(chargeLink.syntax)) return "link";
    if (key.same(chargeModule.syntax)) return "module";
    if (key.same(chargeFunction.syntax)) return "function";
    if (key.same(chargeParameter.syntax)) return "parameter";
    if (key.same(chargeType.syntax)) return "type";
    if (key.same(chargeAlias.syntax)) return "alias";
    if (key.same(chargeExpression.syntax)) return "expression";
    if (key.same(chargeStatement.syntax)) return "statement";
    if (key.same(chargeBinding.work.semantic)) return "binding";
    if (key.same(chargeHeaders.work.semantic)) return "headers";
    if (key.same(chargeBodies.work.semantic)) return "bodies";
    if (key.same(chargePublication.work.semantic)) return "publication";
    if (key.same(chargeSpecialization.semantic)) return "specialization";
    if (key.same(chargeConformance.semantic)) return "conformance";
    if (key.same(chargeFlow.semantic)) return "flow";
    if (key.same(chargeAccess.semantic)) return "access";
    if (key.same(chargeStorage.semantic)) return "storage";
    if (key.same(chargeConstant.semantic)) return "constant";
    if (key.same(chargeLiteral.semantic)) return "literal";
    if (key.same(chargeCandidate.semantic)) return "candidate";
    if (key.same(chargeResolution.semantic)) return "resolution";
    if (key.same(chargeDependency.semantic)) return "dependency";
    if (key.same(chargeAlternatives.semantic)) return "alternatives";
    if (key.same(chargeOrdering.semantic)) return "ordering";
    if (key.same(chargeSelection.semantic)) return "selection";
    if (key.same(chargeSubstitution.semantic)) return "substitution";
    if (key.same(chargeRelation.semantic)) return "relation";
    throw new Error("Unknown activity");
}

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
        if (site.depth === 0) return Charge.at(site.span.key(), site.span, chargeConstant.semantic, null, 0);
        const active = rowCount(this.frames) - 1;
        const rows = exchangeRow<List<Span> | null>(this.frames, active, null);
        return Charge.at(site.span.key(), site.span, chargeConstant.semantic, move(rows), site.depth);
    }
}

export class Charge {
    readonly key: ModuleKey | null;
    readonly span: Span | null;
    readonly operation: Variant<Activity, DiagnosticCode>;
    readonly requests: List<Span> | null;
    readonly depth: uint32;

    private constructor(key: ModuleKey | null, span: Span | null, operation: Variant<Activity, DiagnosticCode>,
        requests: owned<List<Span> | null>, depth: uint32) {
        this.key = key;
        this.span = span;
        this.operation = operation;
        this.requests = move(requests);
        this.depth = depth;
    }

    static diagnostic(code: DiagnosticCode, span: Span): Charge {
        return new Charge(span.key(), span, variantRight<Activity, DiagnosticCode>(code), null, 0);
    }

    static at(key: ModuleKey | null, span: Span | null, operation: Activity,
        requests: owned<List<Span> | null>, depth: uint32): Charge {
        if (operation.same(chargeInventory)) {
            if (key !== null || span !== null) invalidRange("Inventory charge site requires no key or span");
        } else if (operation.same(chargeDecode)) {
            if (key === null || span !== null) invalidRange("Decode charge site requires a key and no span");
        } else if (key === null || span === null || key.compare(span.key()) !== 0) {
            invalidRange("Charge site requires a key and span");
        }
        if (depth !== 0 && (!operation.same(chargeConstant.semantic) || requests === null || depth > rowCount(requests))) {
            invalidRange("Invalid evaluation request depth");
        }
        return new Charge(key, span, variantLeft<Activity, DiagnosticCode>(operation), move(requests), depth);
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

    operation(): Operation {
        const operation = this.#charge.operation;
        const activity = projectLeft(operation);
        if (activity !== null) return activityName(activity);
        const code = projectRight(operation);
        if (code === null) throw new Error("Missing diagnostic");
        return codeName(code);
    }
}

export class LimitIssue {
    readonly #capacity: boolean;
    readonly #dimension: Budget;
    readonly #used: uint32;
    readonly #requested: ByteWidth;
    readonly #ceiling: uint32;
    readonly #site: Charge;

    constructor(
        capacity: boolean,
        dimension: Budget,
        used: uint32,
        requested: ByteWidth,
        ceiling: uint32,
        site: owned<Charge>,
    ) {
        this.#capacity = capacity;
        this.#dimension = dimension;
        this.#used = used;
        this.#requested = requested;
        this.#ceiling = ceiling;
        this.#site = move(site);
    }

    kind(): "budget" | "capacity" {
        return this.#capacity ? "capacity" : "budget";
    }

    dimension(): Dimension {
        return dimensionName(this.#dimension);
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
    private readonly dimension: Budget;
    private readonly ceiling: uint32;
    private consumed: uint32;
    private refusal: LimitIssue | null;

    constructor(dimension: Budget, ceiling: uint32) {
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
        if ((!this.dimension.same(budgetNodes) && !this.dimension.same(budgetDiagnostics))
            || this.stopped() || !isUint32(count) || count > this.consumed) throw new Error("Invalid trial prefix");
        this.consumed = count;
    }

    stopped(): boolean {
        return this.refusal !== null;
    }

    issue(this: owned<Counter>): LimitIssue {
        const issue = move(this.refusal);
        if (issue === null) invalidRange("No limit issue recorded");
        return move(issue);
    }

    private debit(this: mut<Counter>, request: uint32): boolean {
        if (!isUint32(request)) invalidRange("Invalid counter request");
        if (!fits(this.consumed, request, this.ceiling)) return false;
        this.consumed += request;
        return true;
    }

    private refuse(this: mut<Counter>, request: uint32, site: owned<Charge>): boolean {
        this.refusal = new LimitIssue(false, this.dimension, this.consumed, requestWidth(request), this.ceiling, move(site));
        return false;
    }

    admit(this: mut<Counter>, request: uint32, site: owned<Charge>): boolean {
        if (this.refusal !== null) return false;
        return this.debit(request) || this.refuse(request, move(site));
    }

    admitEvaluation(this: mut<Counter>, request: uint32, site: EvaluationSite, trail: mut<EvaluationTrail>): boolean {
        if (this.refusal !== null) return false;
        return this.debit(request) || this.refuse(request, trail.refuse(site));
    }

    admitDiagnostic(this: mut<Counter>, code: DiagnosticCode, span: Span): boolean {
        if (this.refusal !== null) return false;
        return this.debit(1) || this.refuse(1, Charge.diagnostic(code, span));
    }

    admitAt(this: mut<Counter>, request: uint32, operation: Activity, span: Span): boolean {
        if (this.refusal !== null) return false;
        return this.debit(request) || this.refuse(request, Charge.at(span.key(), span, operation, null, 0));
    }

    capacity(this: mut<Counter>, request: uint32, site: owned<Charge>): boolean {
        if (this.refusal !== null) return false;
        if (!isUint32(request)) invalidRange("Invalid counter request");
        this.refusal = new LimitIssue(true, this.dimension, this.consumed, requestWidth(request), this.ceiling, move(site));
        return false;
    }
}
