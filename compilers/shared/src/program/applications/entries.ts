import { roleFailureHost, roleFailureClaim } from "../../source/facts.js";
import { Asked } from "../../signatures/descriptions/described.js";
import { Selected } from "../../typing/rows/targets.js";
import { Driver, DriverBodies, EntryPoints } from "../rows/driver.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { AggregateConstant, type Constant, FilledConstant, storedType } from "../../core/storage/constant.js";
import { type ExternalId, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import {
    issueEXTERNAL02,
    issueENTRY01,
    issueENTRY02,
    issueENTRY03,
    issueENTRY04,
    issueENTRY05,
} from "../../diagnostics/codes.js";
import { chargeSelection } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { DeclaredType, Family } from "../../names/declarations/symbol.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { declaredText } from "../../signatures/relations/declared-text.js";
import { AliasHeader, CallableHeader, ClassHeader } from "../../signatures/types/publication.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import type { DriverInput, DriverSource, ModuleKey } from "../../source/project.js";
import { Span } from "../../source/span.js";
import { Routine, TypeAlias } from "../../syntax/nodes/declaration.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import { kindCallable, kindInterface, kindTask, kindVoid } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { ownedPassing, noArguments, type TypeId } from "../../types/rows/type-rows.js";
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
    readonly drivers: borrow<List<DriverInput>, drivers>;

    readonly wrappers: DriverSource | null;

    constructor(
        application: boolean,
        positions: Uint32Vector,
        drivers: List<DriverInput>,
        wrappers: DriverSource | null,
    ) {
        this.wrappers = wrappers;
        this.application = application;
        this.positions = positions;
        this.drivers = drivers;
    }
}

// A program that waits gives a task without a value.
function ends(types: Types, result: TypeId): boolean {
    const kind = types.kind(result);
    return kind.same(kindVoid) || (kind.same(kindTask) && types.kind(types.argument(result, 0)).same(kindVoid));
}

function signature(
    bindings: Bindings,
    headers: Headers,
    id: DeclarationId,
    reports: mut<Reports>,
): DeclarationId | null {
    const syntax = bindings.syntax();
    const node = bindings.definition(id);
    const data = syntax.production(node);
    const header = headers.at(id);
    // An exported function has a written result.
    if (!is<Routine>(data) || data.result === null || !is<CallableHeader>(header)) {
        throw new Error("Missing main signature");
    }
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
        reports.report(
            Finding.plain(issueENTRY03, syntax.span(syntax.child(node, data.parameters.inputs.first)), null),
        );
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

export function application(
    bindings: Bindings,
    headers: Headers,
    file: SyntaxFile,
    reports: mut<Reports>,
): DeclarationId | null {
    const syntax = bindings.syntax();
    if (!reports.admitWork(chargeSelection, 1, syntax.span(file.root()))) {
        return null;
    }
    const name = file.findName("main");
    const visible = name === null ? null : bindings.exportedValue(name);
    const local = name === null ? null : bindings.family(name);
    const exported = is<Family>(visible) ? visible : null;
    const group = local ?? exported;
    if (group !== null) {
        const first = group.first;
        const other =
            group.count() > 1
                ? bindings.overload(group, 1)
                : exported !== null && !first.same(exported.first)
                  ? exported.first
                  : null;
        if (other !== null) {
            reports.report(
                Finding.plain(
                    issueENTRY04,
                    syntax.span(bindings.nameNode(other)),
                    syntax.span(bindings.nameNode(first)),
                ),
            );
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
    if (!is<CallableHeader>(header) || !headers.hasBody(bindings, id) || bindings.template(bindings.definition(id))) {
        return false;
    }
    return !headers.leadsToAst(bindings, header.signature);
}

// Word ids follow first mention, which can precede the export. Sort by the actual export site.
function exportOrder(positions: Uint32Vector): OrderedPositions {
    return new OrderedPositions(positions.count(), (a, b) => {
        const first = positions.at(a);
        const second = positions.at(b);
        return first === second ? 0 : first < second ? -1 : 1;
    });
}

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
            if (!is<DeclaredType>(target)) {
                continue;
            }
            const data = syntax.production(bindings.definition(target.owner));
            if (!is<TypeAlias>(data) || data.parameters !== null) {
                continue;
            }
            const header = headers.at(target.owner);
            if (
                !is<AliasHeader>(header) ||
                headers.types().open(header.target) ||
                headers.leadsToAst(bindings, header.target)
            ) {
                continue;
            }
            const site = bindings.exportSite(name) ?? target.site;
            const origin = new Origin(bindings.nameNode(target.owner), roleWritten);
            items.add(new ExportedAlias(root, file.parsed.rows.words.key(j), header.target, origin));
            positions.append(syntax.span(site).start());
        }
        const order = exportOrder(positions);
        for (let j: uint32 = 0; j < items.count(); j += 1) {
            aliases.add(items.at(new Id<ExportedAlias>(order.at(j))));
        }
    }
    return move(aliases);
}

// Aliases and materialized values can outlive the private check that needed their layouts.
// Publish the missing fields without making an initializer or a cleanup hook reachable.
export function publishLayouts(
    bindings: Bindings,
    headers: mut<Headers>,
    rows: mut<ProgramRows>,
    roots: Roots,
    reports: mut<Reports>,
): boolean {
    let layouts = new Layouts(bindings);
    for (let i: uint32 = 0; i < rows.constants.count(); i += 1) {
        const value = rows.constants.at(new Id<Constant>(i));
        if (!is<AggregateConstant | FilledConstant>(value)) {
            continue;
        }
        const constant: Constant = value;
        const type = storedType(constant);
        if (!rows.hasEvidence(type)) {
            layouts.include(headers, type);
        }
    }
    for (let i: uint32 = 0; i < rows.aliases.count(); i += 1) {
        const type = rows.aliases.at(new Id<ExportedAlias>(i)).type;
        if (!rows.hasEvidence(type)) {
            layouts.include(headers, type);
        }
    }
    if (layouts.count() === 0) {
        return true;
    }
    const first =
        rows.aliases.count() === 0
            ? bindings.syntax().file(roots.positions.at(0)).root()
            : rows.aliases.at(new Id<ExportedAlias>(0)).origin.node;
    const site = bindings.syntax().span(first);
    let promises = new Promises();
    for (let i: uint32 = 0; i < layouts.count(); i += 1) {
        if (!layouts.components(headers, site, rows, reports)) {
            return false;
        }
        const type = layouts.at(i);
        if (rows.hasEvidence(type) || !headers.types().kind(type).same(kindInterface)) {
            continue;
        }
        const use = new InterfaceUse(bindings, site, type);
        if (!use.members(headers, layouts, promises, rows, reports)) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < layouts.count(); i += 1) {
        const type = layouts.at(i);
        if (rows.hasEvidence(type)) {
            continue;
        }
        if (headers.types().kind(type).same(kindInterface)) {
            publishInterface(bindings, promises, headers, type, rows);
        }
        layouts.publish(headers, type, null, false, rows);
    }
    return true;
}

// The symbol table already accounts for re-exports and aliases. Consider each spelling once per root.
export function reserveExports(
    bindings: Bindings,
    headers: mut<Headers>,
    positions: Uint32Vector,
    demand: mut<Demand>,
    reports: mut<Reports>,
): Arena<Entry> | null {
    let entries = new Arena<Entry>();
    const syntax = bindings.syntax();
    for (let i: uint32 = 0; i < positions.count(); i += 1) {
        const file = syntax.file(positions.at(i));
        const root = new Id<ModuleKey>(file.position);
        const count = file.parsed.rows.words.count();
        if (!reports.admitWork(chargeSelection, count, syntax.span(file.root()))) {
            return null;
        }
        let words = new Uint32Vector(count);
        let sites = new Uint32Vector(count);
        for (let j: uint32 = 0; j < count; j += 1) {
            const name = new Id<string>(file.nameBase + j);
            const value = bindings.exportedValue(name);
            if (!is<Family>(value)) {
                continue;
            }
            const site = bindings.exportValueSite(name) ?? bindings.nameNode(value.first);
            words.append(j);
            sites.append(syntax.span(site).start());
        }
        const order = exportOrder(sites);
        for (let slot: uint32 = 0; slot < order.count(); slot += 1) {
            const j = words.at(order.at(slot));
            const name = new Id<string>(file.nameBase + j);
            const value = bindings.exportedValue(name);
            if (!is<Family>(value)) {
                throw new Error("Missing exported function family");
            }
            const site = bindings.exportValueSite(name);
            for (let k: uint32 = 0; k < value.count(); k += 1) {
                const declaration = bindings.overload(value, k);
                if (!offered(bindings, headers, declaration)) {
                    continue;
                }
                const instance = demand.reserve(new InstanceKey(declaration, null, noArguments, null), reports);
                if (instance === null) {
                    return null;
                }
                const origin = new Origin(site ?? bindings.nameNode(declaration), roleWritten);
                entries.add(new Entry(root, file.parsed.rows.words.key(j), instance, origin));
            }
        }
    }
    return move(entries);
}

// Resolve the project inputs through the export tables. None of
// these registrations adds a public library entry.
function driverFile(bindings: Bindings, key: ModuleKey): borrow<SyntaxFile, bindings> {
    const syntax = bindings.syntax();
    for (let i: uint32 = 0; i < syntax.modules; i += 1) {
        const file = syntax.file(i);
        if (file.parsed.unit().key().compare(key) === 0) {
            return file;
        }
    }
    throw new Error("Missing admitted driver module");
}

function executorType(bindings: Bindings, headers: Headers, owner: DeclarationId): TypeId | null {
    const header = headers.at(owner);
    if (!is<ClassHeader>(header) || header.rule === null || headers.types().open(header.type)) {
        return null;
    }
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        const parent = bindings.parent(id);
        if (parent === null || !parent.same(owner)) {
            continue;
        }
        const method = headers.at(id);
        if (!is<CallableHeader>(method) || method.receiver === null || method.external === null) {
            continue;
        }
        const rules = headers.rules(method.external);
        for (let slot: uint32 = 0; slot < rules.parameterCount(); slot += 1) {
            const executor = rules.parameter(slot).executor;
            if (executor !== null && !executor.fresh && executor.owner === null) {
                return header.type;
            }
        }
    }
    return null;
}

function launchInput(bindings: Bindings, headers: Headers, id: DeclarationId): TypeId | null {
    const header = headers.at(id);
    if (
        !is<CallableHeader>(header) ||
        header.receiver !== null ||
        header.external !== null ||
        header.suspension !== null
    ) {
        return null;
    }
    if (bindings.typeCount(id) !== 0 || bindings.quotedCount(id) !== 0 || !headers.hasBody(bindings, id)) {
        return null;
    }
    const types = headers.types();
    const type = header.signature;
    if (
        types.open(type) ||
        types.parameterCount(type) !== 1 ||
        !types.parameterAccess(type, 0).same(ownedPassing) ||
        !types.kind(types.resultType(type)).same(kindVoid)
    ) {
        return null;
    }
    const job = types.parameterType(type, 0);
    if (!types.kind(job).same(kindCallable) || !types.callableOnce(job) || types.parameterCount(job) !== 0) {
        return null;
    }
    return ends(types, types.resultType(job)) ? job : null;
}

export class DriverBindings {
    private start: InstanceId | null;
    private install: InstanceId | null;
    private frame: InstanceId | null;
    private report: InstanceId | null;
    private executor: TypeId | null;
    private host: ExternalId | null;
    private claim: ExternalId | null;

    constructor() {
        this.start = null;
        this.install = null;
        this.frame = null;
        this.report = null;
        this.executor = null;
        this.host = null;
        this.claim = null;
    }

    private launch(bindings: Bindings, headers: Headers, group: Family): boolean {
        if (group.count() !== 2) {
            return false;
        }
        let synchronous = false;
        let asynchronous = false;
        for (let i: uint32 = 0; i < group.count(); i += 1) {
            const id = bindings.overload(group, i);
            const job = launchInput(bindings, headers, id);
            if (job === null) {
                return false;
            }
            if (headers.types().kind(headers.types().resultType(job)).same(kindTask)) {
                asynchronous = true;
            } else {
                synchronous = true;
            }
        }
        return synchronous && asynchronous;
    }

    private bind(
        this: mut<DriverBindings>,
        input: DriverInput,
        headers: mut<Headers>,
        demand: mut<Demand>,
        reports: mut<Reports>,
    ): boolean {
        const name = driverFile(demand.bindings, input.key).findName(input.exported);
        if (name === null) {
            return false;
        }
        if (input.slot === "executor") {
            const target = demand.bindings.exportedType(name);
            if (!is<DeclaredType>(target)) {
                return false;
            }
            const type = executorType(demand.bindings, headers, target.owner);
            if (type === null) {
                return false;
            }
            demand.layouts.include(headers, type);
            this.executor = type;
            return true;
        }
        const group = demand.bindings.exportedValue(name);
        if (!is<Family>(group)) {
            return false;
        }
        if (input.slot === "launch") {
            return this.launch(demand.bindings, headers, group);
        }
        if (group.count() !== 1) {
            return false;
        }
        const id = group.first;
        if (input.slot === "worker") {
            const job = launchInput(demand.bindings, headers, id);
            return job !== null && headers.types().kind(headers.types().resultType(job)).same(kindVoid);
        }
        if (input.slot === "install") {
            if (!headers.canInstall(demand.bindings, id)) {
                return false;
            }
            this.install = demand.reserveDefinition(headers, id, reports);
            return this.install !== null;
        }
        if (input.slot === "frame") {
            if (!headers.canFrame(demand.bindings, id)) {
                return false;
            }
            this.frame = demand.reserveDefinition(headers, id, reports);
            return this.frame !== null;
        }
        if (input.slot === "report") {
            if (!headers.canReport(demand.bindings, id)) {
                return false;
            }
            this.report = demand.reserveDefinition(headers, id, reports);
            return this.report !== null;
        }
        const header = headers.at(id);
        if (
            !is<CallableHeader>(header) ||
            header.external === null ||
            header.receiver !== null ||
            headers.types().open(header.signature)
        ) {
            return false;
        }
        const role = input.slot === "host" ? roleFailureHost : roleFailureClaim;
        const runtime = headers.rules(header.external).effects.runtime;
        if (!role.same(runtime)) {
            return false;
        }
        const target = new Selected(id, null, noArguments, header, null);
        const site = demand.bindings.syntax().span(demand.bindings.nameNode(id));
        const external = demand.external(headers, target, new Asked(site, null), reports);
        if (external === null) {
            return false;
        }
        if (input.slot === "host") {
            this.host = external;
        } else {
            this.claim = external;
        }
        return true;
    }

    resolve(
        this: mut<DriverBindings>,
        roots: Roots,
        headers: mut<Headers>,
        demand: mut<Demand>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        const start = demand.layouts.count();
        for (let i: uint32 = 0; i < rowCount(roots.drivers); i += 1) {
            const input = rowAt(roots.drivers, i);
            if (this.bind(input, headers, demand, reports)) {
                continue;
            }
            const file = driverFile(demand.bindings, input.key);
            if (!reports.hasErrors()) {
                reports.report(Finding.plain(issueEXTERNAL02, demand.bindings.syntax().span(file.root()), null));
            }
            return false;
        }
        // A driver can introduce a receiver or external signature before the first body.
        // The next demand starts at the end of these layouts, so settle their loans here.
        if (demand.layouts.count() !== start) {
            const file = driverFile(demand.bindings, rowAt(roots.drivers, 0).key);
            const site = demand.bindings.syntax().span(file.root());
            if (!demand.settle(headers, start, site, reports)) {
                return false;
            }
        }
        const driver = roots.wrappers;
        if (driver === null) {
            return true;
        }
        rows.plainJob = wrapper(driver.key, "plain", headers, demand, reports);
        demand.plainJob = rows.plainJob;
        if (driver.worker !== null) {
            rows.freshJob = wrapper(driver.key, "fresh", headers, demand, reports);
            rows.scopedJob = wrapper(driver.key, "scoped", headers, demand, reports);
        }
        if (driver.start) {
            this.start = wrapper(driver.key, "start", headers, demand, reports);
        }
        return true;
    }

    points(main: InstanceId | null): EntryPoints {
        const bodies = new DriverBodies(this.start, this.install, this.frame, this.report);
        return new EntryPoints(main, new Driver(bodies, this.executor, this.host, this.claim));
    }
}

export function wrapper(
    key: ModuleKey,
    name: string,
    headers: Headers,
    demand: mut<Demand>,
    reports: mut<Reports>,
): InstanceId | null {
    const file = driverFile(demand.bindings, key);
    const word = file.findName(name);
    const group = word === null ? null : demand.bindings.exportedValue(word);
    if (!is<Family>(group) || group.count() !== 1) {
        throw new Error("Missing checked driver wrapper");
    }
    return demand.reserveDefinition(headers, group.first, reports);
}
