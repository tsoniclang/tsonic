// The names that `export * from` passes on, before the names of the files get their numbers.
import { OrderedPositions } from "../../base/order/order.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { TextIndex } from "../../base/text/text-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { issueLINK11 } from "../../diagnostics/codes.js";
import { chargeResolution } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    type int32,
    is,
    move,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { Contract, Link, ModuleConstant, ModuleList, Routine, TypeAlias } from "../../syntax/nodes/declaration.js";
import { moduleExportList, moduleTypeExport } from "../../syntax/tokens/declaration-roles.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import { Parts } from "../../syntax/nodes/parts.js";
import { patternNames } from "../../syntax/grammar/pattern-names.js";
import { type Closure, Passed } from "../bindings/closure.js";
import { nameAt } from "../declarations/outline.js";

// `export * from` in one file. `site` is the statement.
class Star implements ImplicitlyCopyable {
    readonly file: uint32;
    readonly site: uint32;
    readonly target: uint32;
    readonly typeOnly: boolean;

    constructor(file: uint32, site: uint32, target: uint32, typeOnly: boolean) {
        this.file = file;
        this.site = site;
        this.target = target;
        this.typeOnly = typeOnly;
    }
}

// A name that a file exports. `source` exports it itself. Without a site this is the file. `steps` is the number of files on the way.
class Offer implements ImplicitlyCopyable {
    readonly file: uint32;
    readonly word: uint32;
    readonly source: uint32;
    readonly typeOnly: boolean;
    readonly site: uint32 | null;
    steps: uint32;

    constructor(file: uint32, word: uint32, source: uint32, typeOnly: boolean, site: uint32 | null) {
        this.file = file;
        this.word = word;
        this.source = source;
        this.typeOnly = typeOnly;
        this.site = site;
        this.steps = 0;
    }

    // As it stands in a file with a `*` for this one.
    through(star: Star): Offer {
        let offer = new Offer(star.file, this.word, this.source, this.typeOnly || star.typeOnly, star.site);
        offer.steps = this.steps + 1;
        return offer;
    }
}

function compared(left: uint32, right: uint32): int32 {
    return left < right ? -1 : left === right ? 0 : 1;
}

// What a file exports itself, by a declaration or in a list.
export function explicitExports(file: ParsedFile): TextIndex {
    let names = new TextIndex(0xffff_ffff);
    for (let index: uint32 = 0; index < file.rows.childCount(0); index += 1) {
        const item = file.rows.child(0, index);
        const data = file.rows.production(item);
        if (is<Routine>(data)) {
            if (data.modifiers.exported) {
                names.intern(nameAt(file, item + data.name.offset));
            }
        } else if (is<TypeAlias>(data)) {
            if (data.exported) {
                names.intern(nameAt(file, item + data.name.offset));
            }
        } else if (is<Contract>(data)) {
            if (data.exported) {
                names.intern(nameAt(file, item + data.header.name.offset));
            }
        } else if (is<ModuleConstant>(data)) {
            if (data.exported) {
                constantNames(file, names, item + data.name.offset);
            }
        } else if (is<ModuleList>(data)) {
            listNames(file, names, item, data);
        }
    }
    return move(names);
}

function constantNames(file: ParsedFile, names: mut<TextIndex>, name: uint32): void {
    if (!is<Parts>(file.rows.production(name))) {
        names.intern(nameAt(file, name));
        return;
    }
    const parts = patternNames(file, name);
    for (let index: uint32 = 0; index < parts.count(); index += 1) {
        names.intern(nameAt(file, file.rows.child(parts.at(index), 0)));
    }
}

function listNames(file: ParsedFile, names: mut<TextIndex>, item: uint32, data: ModuleList): void {
    if (!data.role.same(moduleExportList) && !data.role.same(moduleTypeExport)) {
        return;
    }
    for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
        const node = file.rows.child(item, data.links.first + slot);
        const link = file.rows.production(node);
        if (!is<Link>(link)) {
            throw new Error("Expected a module link");
        }
        const alias = link.alias;
        names.intern(nameAt(file, node + (alias === null ? link.name.offset : alias.offset)));
    }
}

class Stars {
    private stars: List<Star>;
    // The stars that lead to a file: one more than the last one, and for each star one more than the one before it.
    private heads: Uint32Vector;
    private links: Uint32Vector;
    private words: TextIndex;
    // The names that each file exports itself, by file and word.
    private own: PairIndex;
    private offers: List<Offer>;
    // A number for each file and word, and the offer for it by the source and by whether it is only a type.
    private slots: PairIndex;
    private known: PairIndex;
    // One for a file where a `*` or what is behind it has a finding, so names can be missing.
    broken: Uint32Vector;

    constructor(count: uint32) {
        this.stars = createList<Star>();
        this.heads = zeros(count);
        this.links = new Uint32Vector(0xffff_ffff);
        this.words = new TextIndex(0xffff_ffff);
        this.own = new PairIndex();
        this.offers = createList<Offer>();
        this.slots = new PairIndex();
        this.known = new PairIndex();
        this.broken = zeros(count);
    }

    empty(): boolean {
        for (let file: uint32 = 0; file < this.broken.count(); file += 1) {
            if (this.broken.at(file) !== 0) {
                return false;
            }
        }
        return rowCount(this.stars) === 0;
    }

    // False if a limit is reached.
    collect(this: mut<Stars>, files: List<ParsedFile>, closure: Closure, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < rowCount(files); position += 1) {
            const file: borrow<ParsedFile> = rowAt(files, position);
            let path: uint32 = 0;
            for (let index: uint32 = 0; index < file.rows.childCount(0) && path < file.pathCount(); index += 1) {
                const item = file.rows.child(0, index);
                const data = file.rows.production(item);
                if (!is<ModuleList>(data) || data.path === null) {
                    continue;
                }
                const target = data.whole ? closure.target(position, path) : null;
                path += 1;
                if (!data.whole) {
                    continue;
                }
                if (target === null) {
                    this.broken.replace(position, 1);
                    continue;
                }
                const other: borrow<ParsedFile> = rowAt(files, target.position);
                if (other.unit().described()) {
                    this.broken.replace(position, 1);
                    if (
                        !reports.report(Finding.named(issueLINK11, file.rows.span(item), file.pathText(path - 1), null))
                    ) {
                        return false;
                    }
                    continue;
                }
                if (!other.complete()) {
                    this.broken.replace(position, 1);
                }
                const next = rowCount(this.stars);
                appendRow(this.stars, new Star(position, item, target.position, data.role.same(moduleTypeExport)));
                this.links.append(this.heads.at(target.position));
                this.heads.replace(target.position, next + 1);
            }
        }
        return true;
    }

    private name(this: mut<Stars>, file: uint32, text: string): void {
        // Each word stands on at least one admitted node. Losing one would remove a real export.
        const word = this.words.intern(text);
        if (word === null) {
            throw new Error("Too many exported names");
        }
        const prior = this.own.insert(file, word, 0);
        if (prior === null) {
            appendRow(this.offers, new Offer(file, word, file, false, null));
        }
    }

    private read(this: mut<Stars>, file: ParsedFile, position: uint32): void {
        const names = explicitExports(file);
        for (let i: uint32 = 0; i < names.count(); i += 1) {
            this.name(position, names.key(i));
        }
    }

    // Each name goes from a file to those that have a `*` for it, until nothing new comes. It ends at a file that exports the name itself.
    spread(this: mut<Stars>, files: List<ParsedFile>, reports: mut<Reports>): boolean {
        let used = zeros(rowCount(files));
        for (let index: uint32 = 0; index < rowCount(this.stars); index += 1) {
            const star: Star = rowAt(this.stars, index);
            used.replace(star.file, 1);
            used.replace(star.target, 1);
        }
        for (let position: uint32 = 0; position < rowCount(files); position += 1) {
            if (used.at(position) !== 0) {
                this.read(rowAt(files, position), position);
            }
        }
        for (let next: uint32 = 0; next < rowCount(this.offers); next += 1) {
            const offer: Offer = rowAt(this.offers, next);
            let link = this.heads.at(offer.file);
            while (link !== 0) {
                const star: Star = rowAt(this.stars, link - 1);
                link = this.links.at(link - 1);
                const site = rowAt(files, star.file).rows.span(star.site);
                if (!reports.admitWork(chargeResolution, 1, site)) {
                    return false;
                }
                if (this.own.lookup(star.file, offer.word) === null) {
                    this.pass(offer.through(star));
                }
            }
        }
        this.spoil();
        return true;
    }

    private pass(this: mut<Stars>, offer: Offer): void {
        const fresh = this.slots.count();
        const slot = this.slots.insert(offer.file, offer.word, fresh) ?? fresh;
        const side: uint32 = offer.typeOnly ? 1 : 0;
        const next = rowCount(this.offers);
        const prior = this.known.insert(slot, offer.source * 2 + side, next);
        if (prior === null) {
            appendRow(this.offers, offer);
            return;
        }
        // The shortest way counts, and of those the first statement of the file. No way that is found later is shorter.
        const known: Offer = rowAt(this.offers, prior);
        const site = known.site;
        if (known.steps === offer.steps && site !== null && offer.site !== null && offer.site < site) {
            exchangeRow(this.offers, prior, offer);
        }
    }

    // A file that passes on what a file with a finding exports has no complete list either.
    private spoil(this: mut<Stars>): void {
        let open = new Uint32Vector(0xffff_ffff);
        for (let file: uint32 = 0; file < this.broken.count(); file += 1) {
            if (this.broken.at(file) !== 0) {
                open.append(file);
            }
        }
        while (open.count() !== 0) {
            let link = this.heads.at(open.pop());
            while (link !== 0) {
                const file = rowAt(this.stars, link - 1).file;
                link = this.links.at(link - 1);
                if (this.broken.at(file) !== 0) {
                    continue;
                }
                this.broken.replace(file, 1);
                open.append(file);
            }
        }
    }

    private compare(left: uint32, right: uint32): int32 {
        const first: Offer = rowAt(this.offers, left);
        const second: Offer = rowAt(this.offers, right);
        const file = compared(first.file, second.file);
        if (file !== 0) {
            return file;
        }
        const site = compared(first.site ?? 0, second.site ?? 0);
        return site !== 0 ? site : compared(left, right);
    }

    // The rows in the order of the files, and in each file in the order of its statements.
    write(files: mut<List<ParsedFile>>, closure: mut<Closure>): void {
        const order = new OrderedPositions(rowCount(this.offers), (left, right) => this.compare(left, right));
        let next: uint32 = 0;
        for (let file: uint32 = 0; file < rowCount(files); file += 1) {
            closure.beginPassed(this.broken.at(file) !== 0);
            while (next < order.count() && rowAt(this.offers, order.at(next)).file === file) {
                const offer: Offer = rowAt(this.offers, order.at(next));
                next += 1;
                const site = offer.site;
                if (site === null) {
                    continue;
                }
                const text = this.words.key(offer.word);
                const word = editRow(files, file).admit(text);
                closure.pass(new Passed(word, offer.source, site, offer.typeOnly));
            }
        }
    }
}

// False if a limit is reached.
export function passNames(files: mut<List<ParsedFile>>, closure: mut<Closure>, reports: mut<Reports>): boolean {
    let stars = new Stars(rowCount(files));
    if (!stars.collect(files, closure, reports)) {
        return false;
    }
    if (stars.empty()) {
        return true;
    }
    if (!stars.spread(files, reports)) {
        return false;
    }
    stars.write(files, closure);
    return true;
}
