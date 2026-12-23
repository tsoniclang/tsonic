import { Id } from "../base/id.js";
import type { Uint32Vector } from "../base/uint32-vector.js";
import { InstanceKey } from "../core/key.js";
import { issueENTRY01, issueENTRY02, issueENTRY03, issueENTRY04, issueENTRY05 } from "../diagnostics/codes.js";
import { chargeSelection } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../names/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import { Family } from "../names/symbol.js";
import { Error, is, type borrow, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/completed.js";
import { CallableHeader } from "../signatures/publication.js";
import type { ModuleKey } from "../source/project.js";
import { Span } from "../source/span.js";
import { externalOperation, Routine } from "../syntax/declaration.js";
import type { SyntaxFile } from "../syntax/file.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { kindTask, kindVoid } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { noArguments, type TypeId } from "../types/type-rows.js";
import { Entry } from "./boundary.js";
import type { Demand } from "./demand.js";
import type { ProgramRows } from "./program.js";
import { type TypeSource, writtenType } from "./type-text.js";

export class Roots {
    readonly application: boolean;
    readonly positions: borrow<Uint32Vector, positions>;

    constructor(application: boolean, positions: Uint32Vector) {
        this.application = application;
        this.positions = positions;
    }
}

// The names of a program that is not made yet.
class DeclaredSource implements TypeSource {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly headers: borrow<Headers, headers>;

    constructor(bindings: Bindings, headers: Headers) {
        this.bindings = bindings;
        this.headers = headers;
    }

    types(): borrow<Types> { return this.headers.types(); }
    nameOf(declaration: DeclarationId): string { return spelling(this.bindings.syntax(), this.bindings.nameNode(declaration)); }
}

// A program that waits gives a task without a value.
function ends(types: Types, result: TypeId): boolean {
    const kind = types.kind(result);
    return kind.same(kindVoid) || (kind.same(kindTask) && types.kind(types.argument(result, 0)).same(kindVoid));
}

function signature(bindings: Bindings, headers: Headers, id: DeclarationId, reports: mut<Reports>): DeclarationId | null {
    const syntax = bindings.syntax();
    const node = bindings.definition(id);
    const data = syntax.production(node);
    const header = headers.at(id);
    if (!is<Routine>(data) || !is<CallableHeader>(header)) throw new Error("Missing main signature");
    if (externalOperation(data)) {
        reports.report(Finding.plain(issueENTRY01, syntax.span(bindings.nameNode(id)), null));
        return null;
    }
    const list = data.parameters.typeParameters;
    if (list !== null) {
        reports.report(Finding.plain(issueENTRY05, syntax.span(list.of(node)), null));
        return null;
    }
    const inputs = data.parameters.inputs;
    if (inputs.count !== 0) {
        reports.report(Finding.plain(issueENTRY03, syntax.span(syntax.child(node, inputs.first)), null));
        return null;
    }
    const types = headers.types();
    const result = types.resultType(header.signature);
    if (!ends(types, result)) {
        const actual = writtenType(new DeclaredSource(bindings, headers), result);
        const span = syntax.span(data.written().of(node));
        reports.report(Finding.difference(issueENTRY02, span, null, "void or Task<void>", actual));
        return null;
    }
    return id;
}

export function application(bindings: Bindings, headers: Headers, file: SyntaxFile, reports: mut<Reports>): DeclarationId | null {
    const syntax = bindings.syntax();
    if (!reports.admitWork(chargeSelection, 1, syntax.span(file.root()))) return null;
    const name = file.findName("main");
    const visible = name === null ? null : bindings.exportedValue(name);
    const local = name === null ? null : bindings.family(name);
    const exported = is<Family>(visible) ? visible : null;
    const group = local ?? exported;
    if (group !== null) {
        const first = group.first;
        const other = group.count() > 1 ? bindings.overload(group, 1)
            : exported !== null && !first.same(exported.first) ? exported.first : null;
        if (other !== null) {
            reports.report(Finding.plain(issueENTRY04, syntax.span(bindings.nameNode(other)),
                syntax.span(bindings.nameNode(first))));
            return null;
        }
    }
    if (exported === null) {
        const unit = file.parsed.unit();
        const end = unit.text().length;
        const site = local === null ? new Span(unit.key(), end, end) : syntax.span(bindings.nameNode(local.first));
        reports.report(Finding.plain(issueENTRY01, site, null));
        return null;
    }
    return signature(bindings, headers, exported.first, reports);
}

// A function with a body that needs no arguments for types.
function offered(syntax: Syntax, node: NodeId): boolean {
    const data = syntax.production(node);
    return is<Routine>(data) && data.body !== null && typeParameterCount(syntax, node) === 0;
}

// The symbol table already accounts for re-exports and aliases. Consider each spelling once per root.
export function library(bindings: Bindings, roots: Roots, demand: mut<Demand>, rows: mut<ProgramRows>,
    reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    for (let i: uint32 = 0; i < roots.positions.count(); i += 1) {
        const file = syntax.file(roots.positions.at(i));
        const root = new Id<ModuleKey>(file.position);
        const count = file.parsed.rows.words.count();
        if (!reports.admitWork(chargeSelection, count, syntax.span(file.root()))) return false;
        for (let j: uint32 = 0; j < count; j += 1) {
            const value = bindings.exportedValue(new Id<string>(file.nameBase + j));
            if (!is<Family>(value)) continue;
            for (let k: uint32 = 0; k < value.count(); k += 1) {
                const declaration = bindings.overload(value, k);
                if (!offered(syntax, bindings.definition(declaration))) continue;
                const instance = demand.reserve(new InstanceKey(declaration, null, noArguments), reports);
                if (instance === null) return false;
                rows.entries.add(new Entry(root, file.parsed.rows.words.key(j), instance));
            }
        }
    }
    return true;
}
