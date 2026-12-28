import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { AggregateConstant, type Constant, FilledConstant, storedType } from "../../core/storage/constant.js";
import { InstanceKey } from "../../core/storage/key.js";
import { issueENTRY01, issueENTRY02, issueENTRY03, issueENTRY04, issueENTRY05 } from "../../diagnostics/codes.js";
import { chargeSelection } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { DeclaredType, Family } from "../../names/declarations/symbol.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { declaredText } from "../../signatures/relations/declared-text.js";
import { AliasHeader, CallableHeader } from "../../signatures/types/publication.js";
import type { ModuleKey } from "../../source/project.js";
import { Span } from "../../source/span.js";
import { Routine, TypeAlias } from "../../syntax/nodes/declaration.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import { kindInterface, kindTask, kindVoid } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { noArguments, type TypeId } from "../../types/rows/type-rows.js";
import { OrderedPositions } from "../../base/order/order.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { Entry, ExportedAlias } from "../rows/boundary.js";
import { Layouts } from "../types/layouts.js";
import { Promises } from "../loans/promises.js";
import type { ProgramRows } from "../rows/program.js";
import { InterfaceUse, publishInterface } from "./requirements.js";
import type { Demand } from "./demand.js";

export class Roots {
    readonly application: boolean;
    readonly positions: borrow<Uint32Vector, positions>;
    readonly providers: borrow<Uint32Vector, providers>;

    constructor(application: boolean, positions: Uint32Vector, providers: Uint32Vector) {
        this.application = application;
        this.positions = positions;
        this.providers = providers;
    }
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
    // An exported function has a written result.
    if (!is<Routine>(data) || data.result === null || !is<CallableHeader>(header)) throw new Error("Missing main signature");
    if (header.external !== null) {
        reports.report(Finding.plain(issueENTRY01, syntax.span(bindings.nameNode(id)), null));
        return null;
    }
    const list = data.parameters.typeParameters;
    if (bindings.typeCount(id) !== 0 && list !== null) {
        reports.report(Finding.plain(issueENTRY05, syntax.span(list.of(node)), null));
        return null;
    }
    const types = headers.types();
    if (types.parameterCount(header.signature) + bindings.quotedCount(id) !== 0) {
        reports.report(Finding.plain(issueENTRY03, syntax.span(syntax.child(node, data.parameters.inputs.first)), null));
        return null;
    }
    const result = types.resultType(header.signature);
    if (!ends(types, result)) {
        const actual = declaredText(bindings, headers, result);
        const span = syntax.span(data.result.of(node));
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

// A function whose body does not wait for a call, and that not only the compiler runs. The result of an export is written, so
// its signature shows that.
function offered(bindings: Bindings, headers: mut<Headers>, id: DeclarationId): boolean {
    const header = headers.at(id);
    if (!is<CallableHeader>(header) || !headers.hasBody(bindings, id) || bindings.template(bindings.definition(id))) return false;
    return !headers.leadsToAst(bindings, header.signature);
}

// Word ids follow first mention, which can precede the export. Sort by the actual export site.
export function aliasesOf(bindings: Bindings, headers: mut<Headers>, roots: Roots): Arena<ExportedAlias> {
    let aliases = new Arena<ExportedAlias>();
    const syntax = bindings.syntax();
    for (let i: uint32 = 0; i < roots.positions.count(); i += 1) {
        const file = syntax.file(roots.positions.at(i));
        const root = new Id<ModuleKey>(file.position);
        let items = new Arena<ExportedAlias>();
        let positions = new Uint32Vector(file.parsed.rows.words.count());
        for (let j: uint32 = 0; j < file.parsed.rows.words.count(); j += 1) {
            const name = new Id<string>(file.nameBase + j);
            const target = bindings.exportedType(name);
            if (!is<DeclaredType>(target)) continue;
            const data = syntax.production(bindings.definition(target.owner));
            if (!is<TypeAlias>(data) || data.parameters !== null) continue;
            const header = headers.at(target.owner);
            if (!is<AliasHeader>(header) || headers.types().open(header.target) || headers.leadsToAst(bindings, header.target)) continue;
            const site = bindings.exportSite(name) ?? target.site;
            const origin = new Origin(bindings.nameNode(target.owner), roleWritten);
            items.add(new ExportedAlias(root, file.parsed.rows.words.key(j), header.target, origin));
            positions.append(syntax.span(site).start());
        }
        const order = new OrderedPositions(items.count(), (a, b) => {
            const first = positions.at(a);
            const second = positions.at(b);
            return first === second ? 0 : first < second ? -1 : 1;
        });
        for (let j: uint32 = 0; j < items.count(); j += 1) {
            aliases.add(items.at(new Id<ExportedAlias>(order.at(j))));
        }
    }
    return move(aliases);
}

// Aliases and materialized values can outlive the private check that needed their layouts.
// Publish the missing fields without making an initializer or a cleanup hook reachable.
export function publishLayouts(bindings: Bindings, headers: mut<Headers>, rows: mut<ProgramRows>, roots: Roots, reports: mut<Reports>): boolean {
    let layouts = new Layouts(bindings);
    for (let i: uint32 = 0; i < rows.constants.count(); i += 1) {
        const value = rows.constants.at(new Id<Constant>(i));
        if (!is<AggregateConstant | FilledConstant>(value)) continue;
        const type = storedType(value);
        if (type !== null && !rows.hasEvidence(type)) layouts.include(headers, type);
    }
    for (let i: uint32 = 0; i < rows.aliases.count(); i += 1) {
        const type = rows.aliases.at(new Id<ExportedAlias>(i)).type;
        if (!rows.hasEvidence(type)) layouts.include(headers, type);
    }
    if (layouts.count() === 0) return true;
    const first = rows.aliases.count() === 0 ? bindings.syntax().file(roots.positions.at(0)).root()
        : rows.aliases.at(new Id<ExportedAlias>(0)).origin.node;
    const site = bindings.syntax().span(first);
    let promises = new Promises();
    for (let i: uint32 = 0; i < layouts.count(); i += 1) {
        if (!layouts.components(headers, site, rows, reports)) return false;
        const type = layouts.at(i);
        if (rows.hasEvidence(type) || !headers.types().kind(type).same(kindInterface)) continue;
        const use = new InterfaceUse(bindings, site, type);
        if (!use.members(headers, layouts, promises, rows, reports)) return false;
    }
    for (let i: uint32 = 0; i < layouts.count(); i += 1) {
        const type = layouts.at(i);
        if (rows.hasEvidence(type)) continue;
        if (headers.types().kind(type).same(kindInterface)) publishInterface(bindings, promises, headers, type, rows);
        layouts.publish(headers, type, null, false, rows);
    }
    return true;
}

// The symbol table already accounts for re-exports and aliases. Consider each spelling once per root.
export function reserveExports(bindings: Bindings, headers: mut<Headers>, positions: Uint32Vector, demand: mut<Demand>, reports: mut<Reports>): Arena<Entry> | null {
    let entries = new Arena<Entry>();
    const syntax = bindings.syntax();
    for (let i: uint32 = 0; i < positions.count(); i += 1) {
        const file = syntax.file(positions.at(i));
        const root = new Id<ModuleKey>(file.position);
        const count = file.parsed.rows.words.count();
        if (!reports.admitWork(chargeSelection, count, syntax.span(file.root()))) return null;
        for (let j: uint32 = 0; j < count; j += 1) {
            const name = new Id<string>(file.nameBase + j);
            const value = bindings.exportedValue(name);
            if (!is<Family>(value)) continue;
            const site = bindings.exportValueSite(name);
            for (let k: uint32 = 0; k < value.count(); k += 1) {
                const declaration = bindings.overload(value, k);
                if (!offered(bindings, headers, declaration)) continue;
                const instance = demand.reserve(new InstanceKey(declaration, null, noArguments, null), reports);
                if (instance === null) return null;
                const origin = new Origin(site ?? bindings.nameNode(declaration), roleWritten);
                entries.add(new Entry(root, file.parsed.rows.words.key(j), instance, origin));
            }
        }
    }
    return move(entries);
}
