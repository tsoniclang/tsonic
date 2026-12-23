import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { TextIndex } from "../base/text-index.js";
import { issueACCESS01, issueACCESS02, issueACCESS03, issueARROW02, issueEXTERNAL01, issueEXTERNAL02, issueFIELD02,
    issueFIELD03, issueFIELD06, issueLOAN01, issueLOAN02, issueLOCAL01, issueLOCAL02, issueLOCAL03, issueMOVE01, issueMOVE02,
    issueUNSAFE01, issueUNSAFE02, issueUNSAFE03 } from "../diagnostics/codes.js";
import type { DiagnosticCode } from "../diagnostics/detail.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { ParameterList, PassingMode, TypeId, TypeRow } from "../types/type-rows.js";
import { Unresolved } from "./returned.js";

function token(access: PassingMode): uint32 {
    if (access.owned()) return 0;
    return access.mutable() ? 2 : 1;
}

// What the `return` statements of a body give, without a task. Null if every way throws.
export class BodyType implements ImplicitlyCopyable {
    readonly type: TypeId | null;

    constructor(type: TypeId | null) { this.type = type; }
}

// What the trials of one function have shown.
export class Trials {
    // A path from an arrow through the types of its names from outside. An arrow always has the same names.
    private steps: PairIndex;
    // By the end of a path through the inputs and the type of the result: 1 if the body fits.
    private answers: PairIndex;
    // By the end of a path through the inputs: what the body gives.
    private results: PairIndex;
    private texts: TextIndex;
    // The function whose result this check needs first.
    private missing: Unresolved | null;

    constructor() {
        this.steps = new PairIndex();
        this.answers = new PairIndex();
        this.results = new PairIndex();
        this.texts = new TextIndex(0xffff_ffff);
        this.missing = null;
    }

    // Ends the check, with everything that is tried around this place.
    need(this: mut<Trials>, site: NodeId, declaration: DeclarationId, reports: mut<Reports>): void {
        if (reports.suspend()) this.missing = new Unresolved(site, declaration);
    }

    // What the check that has just ended needs. Its findings do not count.
    unresolved(this: mut<Trials>, reports: mut<Reports>): Unresolved | null {
        const missing = this.missing;
        this.missing = null;
        if (missing !== null) reports.resume();
        return missing;
    }

    step(this: mut<Trials>, from: uint32, token: uint32): uint32 {
        const next = this.steps.count() + 1;
        return this.steps.insert(from, token, next) ?? next;
    }

    text(this: mut<Trials>, value: string): uint32 {
        const text = this.texts.intern(value);
        if (text === null) throw new Error("Too many known texts");
        return text;
    }

    // The path goes on through the first inputs, which the arrow writes, and how the result of the body leaves it.
    opened(this: mut<Trials>, path: uint32, inputs: ParameterList, count: uint32, access: PassingMode): uint32 {
        let end = this.step(path, token(access));
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            end = this.step(end, inputs.types().at(slot).position);
            end = this.step(end, token(inputs.access(slot)));
        }
        return end;
    }

    given(path: uint32): BodyType | null {
        const known = this.results.lookup(path, 0);
        if (known === null) return null;
        return new BodyType(known === 0 ? null : new Id<TypeRow>(known - 1));
    }

    give(this: mut<Trials>, path: uint32, body: BodyType): void {
        const type = body.type;
        this.results.insert(path, 0, type === null ? 0 : type.position + 1);
    }

    answer(path: uint32, type: TypeId): boolean | null {
        const fits = this.answers.lookup(path, type.position);
        return fits === null ? null : fits !== 0;
    }

    record(this: mut<Trials>, path: uint32, type: TypeId, fits: boolean): void {
        this.answers.insert(path, type.position, fits ? 1 : 0);
    }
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

// Whether a finding of a trial, from `first` on, says that the types do not fit.
export function contradicted(first: uint32, reports: Reports): boolean {
    for (let i = first; i < reports.findingCount(); i += 1) {
        const code = reports.codeAt(i);
        if (permission(code)) continue;
        return true;
    }
    return false;
}
