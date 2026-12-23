import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { issueACCESS01, issueACCESS02, issueACCESS03, issueARROW02, issueBODY01, issueEXTERNAL01, issueEXTERNAL02, issueFIELD02,
    issueFIELD03, issueFIELD06, issueLOAN01, issueLOAN02, issueLOCAL01, issueLOCAL02, issueLOCAL03, issueMOVE01, issueMOVE02,
    issueUNSAFE01, issueUNSAFE02, issueUNSAFE03 } from "../diagnostics/codes.js";
import type { DiagnosticCode } from "../diagnostics/detail.js";
import type { Reports } from "../diagnostics/reports.js";
import { Id } from "../base/id.js";
import { CoreDeclaration } from "../names/core.js";
import { LocalValue, ParameterValue } from "../names/symbol.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { Call } from "../syntax/expression.js";
import { Literal } from "../syntax/leaves.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { TypeId, TypeList, TypeRow } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";

// What the trials of one function have shown.
export class Trials {
    // A path from an arrow through the types of its names from outside. An arrow always has the same names.
    private steps: PairIndex;
    // By the end of a path and the signature: 1 if the body fits.
    private answers: PairIndex;

    constructor() {
        this.steps = new PairIndex();
        this.answers = new PairIndex();
    }

    private step(this: mut<Trials>, from: uint32, token: uint32): uint32 {
        const next = this.steps.count() + 1;
        return this.steps.insert(from, token, next) ?? next;
    }

    path(this: mut<Trials>, arrow: NodeId, names: TypeList): uint32 {
        let end = this.step(0, arrow.position);
        for (let i: uint32 = 0; i < names.count(); i += 1) end = this.step(end, names.at(i).position);
        return end;
    }

    answer(path: uint32, type: TypeId): boolean | null {
        const fits = this.answers.lookup(path, type.position);
        return fits === null ? null : fits !== 0;
    }

    record(this: mut<Trials>, path: uint32, type: TypeId, fits: boolean): void {
        this.answers.insert(path, type.position, fits ? 1 : 0);
    }
}

// The types of the names from outside, or null if the answer can depend on more than them.
export function outerTypes(bindings: Bindings, rows: TypedRows, arrow: NodeId): TypeList | null {
    let types = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < bindings.captureCount(arrow); i += 1) {
        const use = bindings.capture(arrow, i);
        // `this` has one type in a function.
        if (is<Literal>(bindings.syntax().production(use.occurrence))) continue;
        const value = bindings.value(use.occurrence);
        if (!is<LocalValue>(value) && !is<ParameterValue>(value)) throw new Error("Expected a captured local");
        const local = rows.locals.resolve(value);
        if (local === null || rows.known.local(rows.expressions, local) !== null) return null;
        types.append(rows.locals.at(local).type);
    }
    return move(types);
}

// These depend on what is allowed, and the types fit.
function permission(code: DiagnosticCode): boolean {
    const name = code.name;
    return name === issueLOCAL01.name || name === issueLOCAL02.name || name === issueLOCAL03.name
        || name === issueMOVE01.name || name === issueMOVE02.name
        || name === issueACCESS01.name || name === issueACCESS02.name || name === issueACCESS03.name
        || name === issueFIELD02.name || name === issueFIELD03.name || name === issueFIELD06.name
        || name === issueLOAN01.name || name === issueLOAN02.name || name === issueARROW02.name
        || name === issueUNSAFE01.name || name === issueUNSAFE02.name || name === issueUNSAFE03.name
        || name === issueEXTERNAL01.name || name === issueEXTERNAL02.name;
}

function requests(bindings: Bindings, arrow: NodeId): boolean {
    const syntax = bindings.syntax();
    const end = syntax.subtreeEnd(arrow);
    for (let position = arrow.position; position < end; position += 1) {
        const node = new Id<Node>(position);
        if (!is<Call>(syntax.production(node))) continue;
        const target = bindings.callTarget(node);
        if (is<CoreDeclaration>(target) && target.isComptimeOperation()) return true;
    }
    return false;
}

// Whether a finding of a trial, from `first` on, says that the types do not fit.
export function contradicted(bindings: Bindings, arrow: NodeId, first: uint32, reports: Reports): boolean {
    for (let i = first; i < reports.findingCount(); i += 1) {
        const code = reports.codeAt(i);
        if (permission(code)) continue;
        // The answer of a request can still decide which way the body ends.
        if (code.name === issueBODY01.diagnostic.name && requests(bindings, arrow)) continue;
        return true;
    }
    return false;
}
