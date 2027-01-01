import { TextIndex } from "../../base/text/text-index.js";
import { compareScalars } from "../../base/text/text-order.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { CoreCatalog } from "../declarations/core.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { OrderedPositions } from "../../base/order/order.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { issueLINK01, issueLINK07, issueLINK09 } from "../../diagnostics/codes.js";
import { Counter } from "../../diagnostics/counter.js";
import { budgetWork, chargeResolution } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import { maximumNesting, Reports } from "../../diagnostics/reports.js";
import {
    is,
    move,
    Error,
    type borrow,
    type ImplicitlyCopyable,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import {
    appendRow,
    createList,
    editRow,
    exchangeRow,
    popRow,
    rowAt,
    rowCount,
    swapRows,
    type List,
} from "../../platform/list.js";
import { type Catalog, TargetSet } from "../../source/catalog.js";
import type { Items } from "../../source/items.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../source/limits.js";
import { languagePath, type ModuleId, ModuleKey, type UnitSource } from "../../source/project.js";
import { Span } from "../../source/span.js";
import { ModuleList } from "../../syntax/nodes/declaration.js";
import { parseModule } from "../../syntax/declarations/declarations.js";
import type { ParsedFile, SyntaxFile } from "../../syntax/events/file.js";
import { compareUnits, Syntax } from "../../syntax/tree/tree.js";
import { AmbientModule, SlashModule, type SlashSetting } from "../bindings/ambient.js";
import type { Closure, ModuleTarget } from "../bindings/closure.js";
import { catalogModule, defaultImports, languageModule, needsAst } from "../declarations/language.js";
import { Outline } from "../declarations/outline.js";
import { Address, type AddressId, type ModulePaths } from "./paths.js";
import { nativePath, relative, sourcePath, validPackagePath } from "./relative.js";
import { passNames } from "./stars.js";

// The text of an import has an address, leads to a module that a description names, or has a finding (null).
export type Request = AddressId | ModuleId | null;

// An entry of the ambient modules of a package. `place` is in its settings.
export class AmbientRequest implements ImplicitlyCopyable {
    // Null for an invalid specifier already reported at its settings.
    readonly address: AddressId | null;
    readonly owner: string;
    readonly specifier: string;
    readonly place: Span;

    constructor(address: AddressId | null, owner: owned<string>, specifier: owned<string>, place: Span) {
        this.address = address;
        this.owner = owner;
        this.specifier = specifier;
        this.place = place;
    }
}

export class SlashRequest implements ImplicitlyCopyable {
    readonly address: AddressId | null;
    readonly setting: SlashSetting;

    constructor(address: AddressId | null, setting: SlashSetting) {
        this.address = address;
        this.setting = setting;
    }
}

// The catalog is closed. Only the requested lists need nodes, and no list is a module of the output.
class LanguageModules {
    private asked: TextIndex;
    private placed: TextIndex;
    private files: List<ParsedFile>;

    constructor() {
        this.asked = new TextIndex(0xffff_ffff);
        this.placed = new TextIndex(0xffff_ffff);
        this.files = createList<ParsedFile>();
    }

    request(this: mut<LanguageModules>, text: string): void {
        this.asked.intern(text);
        if (text === "lang:all") {
            this.asked.intern("lang:capabilities");
        }
        if (text === "lang:all" || text === "lang:capabilities") {
            this.asked.intern("lang:arithmetic");
        }
    }

    prepare(this: mut<LanguageModules>, core: CoreCatalog, start: uint32): void {
        const order = new OrderedPositions(this.asked.count(), (a, b) =>
            compareScalars(this.asked.key(a), this.asked.key(b)),
        );
        for (let i: uint32 = 0; i < this.asked.count(); i += 1) {
            const name = this.asked.key(order.at(i));
            const unit = catalogModule(core, name, start + rowCount(this.files));
            if (unit === null) {
                continue;
            }
            this.placed.intern(name);
            appendRow(this.files, languageFile(move(unit)));
        }
    }

    resolve(start: uint32, name: string, place: Span, reports: mut<Reports>): ModuleTarget {
        const slot = this.placed.lookup(name);
        if (slot !== null) {
            return new Id<SyntaxFile>(start + slot);
        }
        reports.report(Finding.unavailable(issueLINK07, place, name, null));
        return null;
    }

    append(this: mut<LanguageModules>, files: mut<List<ParsedFile>>, closure: mut<Closure>): void {
        const count = rowCount(this.files);
        for (let i: uint32 = 0; i < count / 2; i += 1) {
            swapRows(this.files, i, count - 1 - i);
        }
        const start = rowCount(files);
        while (rowCount(this.files) !== 0) {
            let source = popRow(this.files);
            let edges = createList<ModuleTarget>();
            for (let i: uint32 = 0; i < source.pathCount(); i += 1) {
                const slot = this.placed.lookup(source.pathText(i));
                if (slot === null) {
                    throw new Error("Missing language dependency");
                }
                appendRow<ModuleTarget>(edges, new Id<SyntaxFile>(start + slot));
            }
            appendRow(files, move(source));
            closure.add(move(edges), null);
            closure.ambients.addFile(new TargetSet());
        }
    }
}

// What is reached from the roots so far. It can go on whenever the caller has added modules. A file is parsed once.
export class Discovery {
    private roots: IdList<ModuleKey>;
    private modules: IdList<ModuleKey>;
    // For each module of the catalog one more than its position in `modules`, or zero.
    private visits: Uint32Vector;
    private files: List<ParsedFile>;
    private edges: List<List<Request>>;
    // For each file, what its headers use. Null for a module of the program.
    private outlines: List<Outline | null>;
    // For each address one if an import has asked for it.
    private asked: Uint32Vector;
    private waiting: IdList<Address>;
    private ambients: List<AmbientRequest>;
    private slashOwners: TextIndex;
    private pending: List<SlashSetting | null>;
    private slashes: List<SlashRequest>;
    private packages: TextIndex;
    private specifiers: TextIndex;
    private entries: PairIndex;
    private language: LanguageModules;

    constructor() {
        this.roots = new IdList<ModuleKey>();
        this.modules = new IdList<ModuleKey>();
        this.visits = new Uint32Vector(0xffff_ffff);
        this.files = createList<ParsedFile>();
        this.edges = createList<List<Request>>();
        this.outlines = createList<Outline | null>();
        this.asked = new Uint32Vector(0xffff_ffff);
        this.waiting = new IdList<Address>();
        this.ambients = createList<AmbientRequest>();
        this.slashOwners = new TextIndex(0xffff_ffff);
        this.pending = createList<SlashSetting | null>();
        this.slashes = createList<SlashRequest>();
        this.packages = new TextIndex(0xffff_ffff);
        this.specifiers = new TextIndex(0xffff_ffff);
        this.entries = new PairIndex();
        this.language = new LanguageModules();
    }

    fileCount(): uint32 {
        return rowCount(this.files);
    }
    file(position: owned<uint32>): borrow<ParsedFile, this> {
        return rowAt(this.files, position);
    }
    request(file: uint32, slot: uint32): Request {
        return rowAt(rowAt(this.edges, file), slot);
    }
    follows(file: uint32, list: ModuleList, link: uint32): boolean {
        const outline: borrow<Outline | null> = rowAt(this.outlines, file);
        return outline === null || outline.follows(this.file(file), list, link);
    }

    selectFile(this: mut<Discovery>, position: owned<uint32>): mut<ParsedFile, this> {
        return editRow(this.files, position);
    }

    beforeSelection(this: mut<Discovery>, position: uint32): void {
        const initial = new Outline(this.file(position));
        exchangeRow<Outline | null>(this.outlines, position, move(initial));
    }

    // Keep ordinary resolution for Tsonic modules. Only still open platform imports need an active use.
    private active(this: mut<Discovery>, position: uint32, paths: ModulePaths, needed: mut<Uint32Vector>): void {
        const file: borrow<ParsedFile> = rowAt(this.files, position);
        if (file.unit().form()) {
            return;
        }
        let outline = new Outline(file);
        let path: uint32 = 0;
        for (let i: uint32 = 0; i < file.rows.childCount(0); i += 1) {
            const node = file.rows.child(0, i);
            const list = file.rows.production(node);
            if (!is<ModuleList>(list) || list.path === null) {
                continue;
            }
            const address = rowAt(rowAt(this.edges, position), path);
            const pending = address !== null && is<Id<Address>>(address) && !paths.answered(address);
            const before: borrow<Outline | null> = rowAt(this.outlines, position);
            outline.keep(file, node, list, pending ? before : null);
            path += 1;
        }
        const uses = outline.paths(file);
        let edges = editRow(this.edges, position);
        for (let i: uint32 = 0; i < file.pathCount(); i += 1) {
            const address = rowAt(edges, i);
            if (address === null || !is<Id<Address>>(address) || paths.answered(address)) {
                continue;
            }
            if (uses.at(i) === 0 && paths.row(address).library) {
                exchangeRow<Request>(edges, i, null);
            } else {
                needed.replace(address.position, 1);
            }
        }
        exchangeRow<Outline | null>(this.outlines, position, move(outline));
    }

    activeUses(this: mut<Discovery>, paths: ModulePaths): void {
        let needed = zeros(this.asked.count());
        for (let i: uint32 = 0; i < this.fileCount(); i += 1) {
            if (!this.file(i).unit().form()) {
                this.active(i, paths, needed);
            } else {
                for (let j: uint32 = 0; j < this.file(i).pathCount(); j += 1) {
                    const address = this.request(i, j);
                    if (address !== null && is<Id<Address>>(address)) {
                        needed.replace(address.position, 1);
                    }
                }
            }
        }
        for (let i: uint32 = 0; i < this.ambientCount(); i += 1) {
            const address = this.ambientAt(i).address;
            if (address !== null) {
                needed.replace(address.position, 1);
            }
        }
        for (let i: uint32 = 0; i < this.slashCount(); i += 1) {
            const address = this.slashAt(i).address;
            if (address !== null) {
                needed.replace(address.position, 1);
            }
        }
        let remaining = new IdList<Address>();
        for (let i: uint32 = 0; i < this.waiting.count(); i += 1) {
            const id = this.waiting.at(i);
            if (needed.at(id.position) !== 0) {
                remaining.append(id);
            }
        }
        this.waiting = move(remaining);
    }

    waitingCount(): uint32 {
        return this.waiting.count();
    }
    waitingAt(position: uint32): AddressId {
        return this.waiting.at(position);
    }

    slashCount(): uint32 {
        return rowCount(this.slashes);
    }
    slashAt(position: uint32): SlashRequest {
        return rowAt(this.slashes, position);
    }

    slash(this: mut<Discovery>, setting: SlashSetting): void {
        this.slashOwners.intern(setting.moduleSpan.key().instance);
        appendRow<SlashSetting | null>(this.pending, setting);
    }

    // The package becomes reachable at its first file, including one reached from a different factory.
    private followSlash(this: mut<Discovery>, owner: string, paths: mut<ModulePaths>, reports: mut<Reports>): void {
        const index = this.slashOwners.lookup(owner);
        if (index === null) {
            return;
        }
        const setting = exchangeRow<SlashSetting | null>(this.pending, index, null);
        if (setting === null) {
            return;
        }
        const site = setting.moduleSpan;
        if (!reports.admitWork(chargeResolution, 1, site)) {
            return;
        }
        const text: borrow<string> = setting.specifier;
        if (languagePath(text)) {
            this.language.request(text);
            appendRow(this.slashes, new SlashRequest(null, setting));
            return;
        }
        const address = addressed(site.key().module, text, site, paths.ending, reports);
        if (address === null) {
            return;
        }
        const id = paths.address(address);
        appendRow(this.slashes, new SlashRequest(id, setting));
        this.ask(id, paths);
    }

    ambientCount(): uint32 {
        return rowCount(this.ambients);
    }
    ambientAt(position: uint32): borrow<AmbientRequest, this> {
        return rowAt(this.ambients, position);
    }

    // A module that every file of a package can use. It is asked for even if none does.
    ambient(
        this: mut<Discovery>,
        owner: string,
        specifier: string | null,
        place: Span,
        paths: mut<ModulePaths>,
        reports: mut<Reports>,
    ): void {
        const instance = this.packages.intern(owner);
        if (specifier === null) {
            return;
        }
        const name = this.specifiers.intern(specifier);
        if (
            instance === null ||
            name === null ||
            this.entries.insert(instance, name, 0) !== null ||
            !validPackagePath(specifier)
        ) {
            appendRow(this.ambients, new AmbientRequest(null, owner, specifier, place));
            reports.report(Finding.unavailable(issueLINK07, place, specifier, null));
            return;
        }
        if (languagePath(specifier)) {
            this.language.request(specifier);
            appendRow(this.ambients, new AmbientRequest(null, owner, specifier, place));
            return;
        }
        const id = paths.address(new Address(owner, specifier, true));
        appendRow(this.ambients, new AmbientRequest(id, owner, specifier, place));
        this.ask(id, paths);
    }

    begin(this: mut<Discovery>, id: ModuleId): void {
        this.roots.append(id);
        this.reach(id);
    }

    // Private driver and description roots have no public entry.
    include(this: mut<Discovery>, id: ModuleId): void {
        this.reach(id);
    }

    private reach(this: mut<Discovery>, id: ModuleId): void {
        while (this.visits.count() <= id.position) {
            this.visits.append(0);
        }
        if (this.visits.at(id.position) !== 0) {
            return;
        }
        this.modules.append(id);
        this.visits.replace(id.position, this.modules.count());
    }

    // False if a limit is reached.
    advance(this: mut<Discovery>, catalog: mut<Catalog>, paths: mut<ModulePaths>, reports: mut<Reports>): boolean {
        if (reports.stopped()) {
            return false;
        }
        this.retry(paths);
        // A file for all targets can come after its module was read.
        for (let position: uint32 = 0; position < catalog.formCount(); position += 1) {
            const form = catalog.formAt(position);
            const module = catalog.inForce(form);
            if (module !== null && this.reached(module)) {
                this.reach(form);
            }
        }
        for (let position = rowCount(this.files); position < this.modules.count(); position += 1) {
            const module = this.modules.at(position);
            const form = catalog.form(module);
            if (form !== null) {
                this.reach(form);
            }
            let file = parseModule(catalog.take(module), reports);
            if (file === null) {
                return false;
            }
            this.followSlash(file.unit().key().instance, paths, reports);
            if (reports.stopped()) {
                return false;
            }
            const outline: Outline | null = file.unit().form() ? new Outline(file) : null;
            if (outline !== null) {
                outline.displace(file);
            }
            const row = this.requests(file, outline, paths, reports);
            if (row === null) {
                return false;
            }
            appendRow(this.files, move(file));
            appendRow(this.edges, move(row));
            appendRow<Outline | null>(this.outlines, move(outline));
        }
        return true;
    }

    private reached(id: ModuleId): boolean {
        return id.position < this.visits.count() && this.visits.at(id.position) !== 0;
    }

    private retry(this: mut<Discovery>, paths: ModulePaths): void {
        let left = new IdList<Address>();
        for (let position: uint32 = 0; position < this.waiting.count(); position += 1) {
            const id = this.waiting.at(position);
            const destination = paths.destination(id);
            if (destination !== null) {
                this.reach(destination);
            } else if (!paths.answered(id)) {
                left.append(id);
            }
        }
        this.waiting = move(left);
    }

    private requests(
        this: mut<Discovery>,
        file: ParsedFile,
        outline: Outline | null,
        paths: mut<ModulePaths>,
        reports: mut<Reports>,
    ): List<Request> | null {
        let row = createList<Request>();
        const needed: Uint32Vector | null = outline === null ? null : outline.paths(file);
        for (let slot: uint32 = 0; slot < file.pathCount(); slot += 1) {
            const site = file.pathSpan(slot);
            if (!reports.admitWork(chargeResolution, 1, site)) {
                return null;
            }
            const known = file.unit().reference(slot);
            if (known !== null || (needed !== null && needed.at(slot) === 0)) {
                // A source imported by a reader can be absent from every other import path.
                if (known !== null) {
                    this.reach(known);
                }
                appendRow<Request>(row, known);
                continue;
            }
            const text = file.pathText(slot);
            if (languagePath(text)) {
                this.language.request(text);
                appendRow<Request>(row, null);
                continue;
            }
            const address = addressed(file.unit().physicalPath(), text, site, paths.ending, reports);
            if (reports.stopped()) {
                return null;
            }
            if (address === null) {
                appendRow<Request>(row, null);
                continue;
            }
            const id = paths.address(address);
            appendRow<Request>(row, id);
            this.ask(id, paths);
        }
        return move(row);
    }

    private ask(this: mut<Discovery>, id: AddressId, paths: ModulePaths): void {
        while (this.asked.count() <= id.position) {
            this.asked.append(0);
        }
        if (this.asked.at(id.position) !== 0) {
            return;
        }
        this.asked.replace(id.position, 1);
        const destination = paths.destination(id);
        if (destination !== null) {
            this.reach(destination);
        } else if (!paths.answered(id)) {
            this.waiting.append(id);
        }
    }

    private defaults(this: mut<Discovery>, count: uint32): void {
        // A written empty list already has a package entry. Give the default only to the others.
        for (let i: uint32 = 0; i < count; i += 1) {
            const key = this.file(i).unit().key();
            if (this.file(i).unit().described() || this.packages.lookup(key.instance) !== null) {
                continue;
            }
            this.packages.intern(key.instance);
            this.language.request(defaultImports);
            appendRow(this.ambients, new AmbientRequest(null, key.instance, defaultImports, new Span(key, 0, 0)));
        }
    }

    private closeSlashes(
        paths: ModulePaths,
        ranks: Uint32Vector,
        closure: mut<Closure>,
        open: boolean,
        reports: mut<Reports>,
    ): void {
        for (let i: uint32 = 0; i < this.slashCount(); i += 1) {
            const row = this.slashAt(i);
            const setting = row.setting;
            const address = row.address;
            if (address === null) {
                const module = this.language.resolve(this.fileCount(), setting.specifier, setting.moduleSpan, reports);
                if (module !== null) {
                    appendRow(closure.slashes, new SlashModule(setting, module));
                }
                continue;
            }
            const target = paths.destination(address);
            if (target === null) {
                if (open || paths.answered(address)) {
                    reports.report(paths.finding(address, setting.moduleSpan, setting.specifier));
                }
                continue;
            }
            const file = new Id<SyntaxFile>(ranks.at(this.visits.at(target.position) - 1));
            appendRow(closure.slashes, new SlashModule(setting, file));
        }
    }

    private rootsInOrder(ranks: Uint32Vector, closure: mut<Closure>): void {
        const count = rowCount(this.files);
        // The numbers of a program follow from the order of its roots, so the order in which the caller names them does not count.
        let chosen = zeros(count);
        for (let index: uint32 = 0; index < this.roots.count(); index += 1) {
            const position = ranks.at(this.visits.at(this.roots.at(index).position) - 1);
            chosen.replace(position, 1);
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            if (chosen.at(position) === 1) {
                closure.roots.append(position);
            }
        }
    }

    // Puts the files in the order of their keys and gives each root and each import its file.
    close(
        this: mut<Discovery>,
        catalog: Catalog,
        paths: ModulePaths,
        closure: mut<Closure>,
        items: owned<Items>,
        reports: mut<Reports>,
    ): Syntax | null {
        const count = rowCount(this.files);
        if (count !== this.modules.count()) {
            throw new Error("Unfinished discovery");
        }
        this.defaults(count);
        this.language.prepare(closure.core(), catalog.count());
        const open = !reports.hasErrors();
        const order = new OrderedPositions(count, (first, second) =>
            compareUnits(this.file(first).unit(), this.file(second).unit()),
        );
        let ranks = new Uint32Vector(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            ranks.append(0);
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            ranks.replace(order.at(position), position);
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            const from = order.at(position);
            let row = createList<ModuleTarget>();
            for (let slot: uint32 = 0; slot < rowCount(rowAt(this.edges, from)); slot += 1) {
                const source = this.file(from);
                const name = source.pathText(slot);
                if (languagePath(name)) {
                    appendRow<ModuleTarget>(row, this.language.resolve(count, name, source.pathSpan(slot), reports));
                    if (reports.stopped()) {
                        return null;
                    }
                    continue;
                }
                const target = this.target(from, slot, paths, open, reports);
                if (target === null) {
                    appendRow<ModuleTarget>(row, null);
                } else if (this.allowed(from, slot, paths, catalog, reports)) {
                    appendRow<ModuleTarget>(row, new Id<SyntaxFile>(ranks.at(this.visits.at(target.position) - 1)));
                } else {
                    appendRow<ModuleTarget>(row, null);
                }
                if (reports.stopped()) {
                    return null;
                }
            }
            closure.add(move(row), exchangeRow<Outline | null>(this.outlines, from, null));
            closure.ambients.addFile(catalog.targets(this.modules.at(from)));
        }
        for (let position: uint32 = 0; position < rowCount(this.ambients); position += 1) {
            const row = rowAt(this.ambients, position);
            const address = row.address;
            if (languagePath(row.specifier)) {
                const module = this.language.resolve(count, row.specifier, row.place, reports);
                if (module === null) {
                    closure.ambients.miss(row.owner);
                } else {
                    closure.ambients.add(
                        new AmbientModule(row.owner, row.specifier, row.place, module),
                        new TargetSet(),
                    );
                }
                continue;
            }
            const target = address === null ? null : paths.destination(address);
            if (target === null || address === null) {
                if (address !== null && (open || paths.answered(address))) {
                    reports.report(paths.finding(address, row.place, row.specifier));
                }
                closure.ambients.miss(row.owner);
                continue;
            }
            const file = new Id<SyntaxFile>(ranks.at(this.visits.at(target.position) - 1));
            closure.ambients.add(new AmbientModule(row.owner, row.specifier, row.place, file), paths.targets(address));
        }
        this.closeSlashes(paths, ranks, closure, open, reports);
        this.rootsInOrder(ranks, closure);
        let files = ordered(this.files, order);
        this.language.append(files, closure);
        if (!passNames(files, closure, reports)) {
            return null;
        }
        const next = catalog.count() + (rowCount(files) - count);
        if (needsAst(files)) {
            appendRow(files, languageFile(languageModule(next)));
        }
        return new Syntax(move(files), move(items));
    }

    // `open`: an import that nobody has answered is a finding.
    private target(
        from: uint32,
        slot: uint32,
        paths: ModulePaths,
        open: boolean,
        reports: mut<Reports>,
    ): ModuleId | null {
        const request = this.request(from, slot);
        if (request === null) {
            return null;
        }
        if (is<Id<ModuleKey>>(request)) {
            return request;
        }
        const destination = paths.destination(request);
        if (destination !== null) {
            return destination;
        }
        const file: borrow<ParsedFile> = rowAt(this.files, from);
        if (open || paths.answered(request)) {
            reports.report(paths.finding(request, file.pathSpan(slot), file.pathText(slot)));
        }
        return null;
    }

    // An address is relative to its importing installation, including re-exports.
    private allowed(from: uint32, slot: uint32, paths: ModulePaths, catalog: Catalog, reports: mut<Reports>): boolean {
        const request = this.request(from, slot);
        if (request === null || !is<Id<Address>>(request)) {
            return true;
        }
        const available = paths.targets(request);
        if (available.covers(catalog.targets(this.modules.at(from)))) {
            return true;
        }
        const file: borrow<ParsedFile> = rowAt(this.files, from);
        reports.report(
            Finding.explainedName(issueLINK09, file.pathSpan(slot), file.pathText(slot), available.listed(), null),
        );
        return false;
    }
}

// The limits of the project are about its own sources, and this one never changes.
function languageFile(source: owned<UnitSource>): ParsedFile {
    const most: uint32 = 10_000;
    const limits = new ProjectLimits(
        new SourceLimits(1, 0xffff_ffff, most, 0),
        new AnalysisLimits(maximumNesting, most, 0),
        new EvaluationLimits(0, 0, 0),
    );
    let reports = new Reports(limits, new Counter(budgetWork, most));
    const file = parseModule(move(source), reports);
    if (file === null || !file.complete()) {
        throw new Error("Invalid source of the language");
    }
    return move(file);
}

function addressed(
    base: string,
    text: string,
    site: Span,
    ending: string | null,
    reports: mut<Reports>,
): Address | null {
    const owner = site.key().instance;
    if (relative(text)) {
        const native = nativePath(text, ending);
        const path = sourcePath(base, text, native);
        if (path !== null) {
            return new Address(owner, path, native);
        }
        reports.report(Finding.named(issueLINK01, site, text, null));
        return null;
    }
    if (validPackagePath(text)) {
        return new Address(owner, text, true);
    }
    reports.report(Finding.unavailable(issueLINK07, site, text, null));
    return null;
}

// Takes the files out of the list.
function ordered(files: mut<List<ParsedFile>>, order: OrderedPositions): List<ParsedFile> {
    const count = rowCount(files);
    let held = createList<ParsedFile | null>();
    while (rowCount(files) !== 0) {
        appendRow<ParsedFile | null>(held, popRow(files));
    }
    let result = createList<ParsedFile>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const file = exchangeRow<ParsedFile | null>(held, count - 1 - order.at(position), null);
        if (file === null) {
            throw new Error("Repeated file");
        }
        appendRow(result, move(file));
    }
    return move(result);
}
