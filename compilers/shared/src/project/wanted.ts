import { Id } from "../base/identity/id.js";
import { OrderedPositions } from "../base/order/order.js";
import { TextIndex } from "../base/text/text-index.js";
import { compareScalars } from "../base/text/text-order.js";
import { Uint32Vector } from "../base/identity/uint32-vector.js";
import { Extent } from "../base/text/units.js";
import type { Discovery } from "../names/modules/discovery.js";
import { pointed } from "../names/declarations/declaration.js";
import type { Address, AddressId, ModulePaths } from "../names/modules/paths.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Catalog } from "../source/catalog.js";
import { ModuleKey } from "../source/project.js";
import { compareSpans, type Span } from "../source/span.js";
import {
    Constructor,
    Contract,
    Field,
    Link,
    ModuleConstant,
    ModuleList,
    Routine,
    TypeAlias,
} from "../syntax/nodes/declaration.js";
import {
    contractExternalClass,
    contractClass,
    moduleExportList,
    moduleTypeExport,
    namespaceLink,
} from "../syntax/tokens/declaration-roles.js";
import { Member } from "../syntax/nodes/expression.js";
import type { ParsedFile } from "../syntax/events/file.js";
import { constructorNameRole, typeHeadName, typeNameRole, valueNameRole } from "../syntax/tokens/leaves.js";
import { Parts } from "../syntax/nodes/parts.js";
import { patternNames } from "../syntax/grammar/pattern-names.js";
import { Identifier } from "../syntax/nodes/production.js";

// A module that is missing, with the names that are used from it and the first place that asks.
export class WantedModule {
    readonly address: Address;
    readonly specifier: string;
    readonly names: List<string>;
    readonly site: Span;
    // The same place for the caller.
    readonly extent: Extent;

    constructor(address: Address, specifier: owned<string>, names: owned<List<string>>, site: Span, extent: Extent) {
        this.address = address;
        this.specifier = specifier;
        this.names = move(names);
        this.site = site;
        this.extent = extent;
    }
}

// How far the collecting is. `rows` is empty unless something is open.
export class Wanted {
    readonly stopped: boolean;
    readonly rows: List<WantedModule>;

    constructor(stopped: boolean, rows: owned<List<WantedModule>>) {
        this.stopped = stopped;
        this.rows = move(rows);
    }
}

function sorted(names: TextIndex): List<string> {
    const order = new OrderedPositions(names.count(), (left, right) =>
        compareScalars(names.key(left), names.key(right)),
    );
    let result = createList<string>();
    for (let position: uint32 = 0; position < names.count(); position += 1) {
        appendRow(result, names.key(order.at(position)));
    }
    return move(result);
}

function nameAt(file: ParsedFile, node: uint32): string {
    const name = identifier(file, node);
    if (name === null) {
        throw new Error("Expected a name");
    }
    return name;
}

function identifier(file: ParsedFile, node: uint32): string | null {
    const data = file.rows.production(node);
    return is<Identifier>(data) ? file.rows.words.key(data.name.position) : null;
}

// All places that ask for one address: the first one, and the names that are used from it.
class Request {
    site: Span;
    specifier: string;
    names: TextIndex;

    constructor(site: Span, specifier: owned<string>) {
        this.site = site;
        this.specifier = specifier;
        this.names = new TextIndex(0xffff_ffff);
    }

    ask(this: mut<Request>, site: Span, specifier: owned<string>): void {
        if (compareSpans(site, this.site) >= 0) {
            return;
        }
        this.site = site;
        this.specifier = specifier;
    }
}

// The names of the types and values that the files of one package use, without those that a file imports or declares at its
// top. A local name can be among them.
class Candidates {
    readonly owner: string;
    names: TextIndex;

    constructor(owner: owned<string>) {
        this.owner = owner;
        this.names = new TextIndex(0xffff_ffff);
    }

    private constant(file: ParsedFile, name: uint32, values: mut<TextIndex>): void {
        if (!is<Parts>(file.rows.production(name))) {
            values.intern(nameAt(file, name));
            return;
        }
        const names = patternNames(file, name);
        for (let index: uint32 = 0; index < names.count(); index += 1) {
            values.intern(nameAt(file, file.rows.child(names.at(index), 0)));
        }
    }

    // What a file explains by itself, as a type and as a value.
    read(this: mut<Candidates>, file: ParsedFile): void {
        let types = new TextIndex(0xffff_ffff);
        let values = new TextIndex(0xffff_ffff);
        for (let index: uint32 = 0; index < file.rows.childCount(0); index += 1) {
            const item = file.rows.child(0, index);
            const data = file.rows.production(item);
            if (is<ModuleList>(data) && data.path !== null) {
                this.links(file, item, data, types, values);
            } else if (is<Routine>(data)) {
                values.intern(nameAt(file, item + data.name.offset));
            } else if (is<ModuleConstant>(data)) {
                this.constant(file, item + data.name.offset, values);
            } else if (is<TypeAlias>(data)) {
                types.intern(nameAt(file, item + data.name.offset));
            } else if (is<Contract>(data)) {
                const name = nameAt(file, item + data.header.name.offset);
                types.intern(name);
                if (data.role.same(contractClass)) {
                    values.intern(name);
                }
            }
        }
        for (let node: uint32 = 0; node < file.count(); node += 1) {
            const data = file.rows.production(node);
            // Local exports can name a declaration or import later in the file.
            if (is<ModuleList>(data) && data.path === null) {
                this.links(file, node, data, types, values);
            }
            if (!is<Identifier>(data)) {
                continue;
            }
            const type = data.role.same(typeNameRole) || data.role.same(typeHeadName);
            if (!type && !data.role.same(valueNameRole) && !data.role.same(constructorNameRole)) {
                continue;
            }
            const name = file.rows.words.key(data.name.position);
            const behind = pointed(name);
            // `Math.size` in the place of a type can be a constant of a class.
            const head = behind === null ? name : behind.space;
            if ((type && behind === null ? types.lookup(head) : values.lookup(head)) === null) {
                this.names.intern(head);
            }
        }
    }

    // A list without a path uses the names, and one with a path that exports does not touch them.
    private links(
        this: mut<Candidates>,
        file: ParsedFile,
        item: uint32,
        data: ModuleList,
        types: mut<TextIndex>,
        values: mut<TextIndex>,
    ): void {
        const exporting = data.role.same(moduleExportList) || data.role.same(moduleTypeExport);
        if (exporting && data.path !== null) {
            return;
        }
        for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
            const node = file.rows.child(item, data.links.first + slot);
            const link = file.rows.production(node);
            if (!is<Link>(link)) {
                throw new Error("Expected a module link");
            }
            const alias = link.alias;
            const name = nameAt(file, node + (alias === null || exporting ? link.name.offset : alias.offset));
            if (exporting) {
                if (types.lookup(name) === null && values.lookup(name) === null) {
                    this.names.intern(name);
                }
            } else {
                types.intern(name);
                values.intern(name);
            }
        }
    }
}

// What the sources ask for. A name can be here without a use, because only the check knows what a name means. Each file is
// read once, and only if the caller asks.
export class Requests {
    private read: uint32;
    // For each address one more than its row, or zero.
    private slots: Uint32Vector;
    private rows: List<Request>;
    private members: TextIndex;
    // For each package with ambient modules. `ambients` of them were read, and `searched` files.
    private candidates: List<Candidates>;
    private ambients: uint32;
    private slashes: uint32;
    private searched: uint32;

    constructor() {
        this.read = 0;
        this.slots = new Uint32Vector(0xffff_ffff);
        this.rows = createList<Request>();
        this.members = new TextIndex(0xffff_ffff);
        this.candidates = createList<Candidates>();
        this.ambients = 0;
        this.slashes = 0;
        this.searched = 0;
    }

    collect(this: mut<Requests>, discovery: Discovery): void {
        while (this.read < discovery.fileCount()) {
            const position = this.read;
            this.scan(discovery, position);
            this.read = position + 1;
        }
        while (this.slashes < discovery.slashCount()) {
            const request = discovery.slashAt(this.slashes);
            this.slashes += 1;
            const address = request.address;
            if (address === null) {
                continue;
            }
            const setting = request.setting;
            const row = this.slot(address, setting.moduleSpan, setting.specifier);
            this.use(row, setting.exported);
        }
        this.collectAmbients(discovery);
    }

    private collectAmbients(this: mut<Requests>, discovery: Discovery): void {
        while (this.ambients < discovery.ambientCount()) {
            const row = discovery.ambientAt(this.ambients);
            this.ambients += 1;
            const address = row.address;
            if (address === null) {
                continue;
            }
            this.slot(address, row.place, row.specifier);
            if (this.package(row.owner) !== null) {
                continue;
            }
            // The files that were read before have to be read for this package.
            this.searched = 0;
            appendRow(this.candidates, new Candidates(row.owner));
        }
        if (rowCount(this.candidates) === 0) {
            return;
        }
        while (this.searched < discovery.fileCount()) {
            const file = discovery.file(this.searched);
            this.searched += 1;
            const position = this.package(file.unit().key().instance);
            if (position !== null) {
                editRow(this.candidates, position).read(file);
            }
        }
    }

    private package(owner: string): uint32 | null {
        for (let position: uint32 = 0; position < rowCount(this.candidates); position += 1) {
            if (rowAt(this.candidates, position).owner === owner) {
                return position;
            }
        }
        return null;
    }

    private slot(this: mut<Requests>, id: AddressId, site: Span, specifier: string): uint32 {
        while (this.slots.count() <= id.position) {
            this.slots.append(0);
        }
        const prior = this.slots.at(id.position);
        if (prior !== 0) {
            editRow(this.rows, prior - 1).ask(site, specifier);
            return prior - 1;
        }
        const next = rowCount(this.rows);
        appendRow(this.rows, new Request(site, specifier));
        this.slots.replace(id.position, next + 1);
        return next;
    }

    private use(this: mut<Requests>, row: uint32, name: string): void {
        let request = editRow(this.rows, row);
        request.names.intern(name);
    }

    private scan(this: mut<Requests>, discovery: Discovery, position: uint32): void {
        const file = discovery.file(position);
        let spaces = new TextIndex(0xffff_ffff);
        let owners = new Uint32Vector(0xffff_ffff);
        let path: uint32 = 0;
        for (let index: uint32 = 0; index < file.rows.childCount(0); index += 1) {
            const item = file.rows.child(0, index);
            const data = file.rows.production(item);
            if (!is<ModuleList>(data) || data.path === null) {
                continue;
            }
            const request = discovery.request(position, path);
            const site = file.pathSpan(path);
            const specifier = file.pathText(path);
            path += 1;
            if (request === null || is<Id<ModuleKey>>(request)) {
                continue;
            }
            const row = this.slot(request, site, specifier);
            for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
                const node = file.rows.child(item, data.links.first + slot);
                if (!discovery.follows(position, data, node)) {
                    continue;
                }
                const link = file.rows.production(node);
                if (!is<Link>(link)) {
                    throw new Error("Expected a module link");
                }
                const name = identifier(file, node + link.name.offset);
                if (name === null) {
                    throw new Error("Expected the name of a link");
                }
                if (!link.role.same(namespaceLink)) {
                    this.use(row, name);
                } else if (spaces.lookup(name) === null) {
                    spaces.intern(name);
                    owners.append(row);
                }
            }
        }
        this.memberNames(file, spaces, owners);
    }

    private declaredMembers(this: mut<Requests>, file: ParsedFile, item: uint32, contract: Contract): void {
        for (let i: uint32 = 0; i < contract.members.count; i += 1) {
            const node = file.rows.child(item, contract.members.first + i);
            const member = file.rows.production(node);
            if (is<Constructor>(member)) {
                this.members.intern("constructor");
            } else if (is<Routine>(member)) {
                const name = identifier(file, node + member.name.offset);
                if (name !== null) {
                    this.members.intern(name);
                }
            } else if (is<Field>(member)) {
                this.members.intern(nameAt(file, node + member.name.offset));
            } else if (is<ModuleConstant>(member)) {
                this.members.intern(nameAt(file, node + member.name.offset));
            }
        }
    }

    private memberNames(this: mut<Requests>, file: ParsedFile, spaces: TextIndex, owners: Uint32Vector): void {
        for (let node: uint32 = 0; node < file.count(); node += 1) {
            const data = file.rows.production(node);
            if (is<Contract>(data) && data.role.same(contractExternalClass)) {
                // A bound class checks its declarations even if no expression calls them.
                this.declaredMembers(file, node, data);
            } else if (is<Member>(data)) {
                const name = identifier(file, node + data.name.offset);
                if (name === null) {
                    continue;
                }
                this.members.intern(name);
                const space = identifier(file, node + data.receiver.offset);
                const owner = space === null ? null : spaces.lookup(space);
                if (owner !== null) {
                    this.use(owners.at(owner), name);
                }
            } else if (is<Identifier>(data) && spaces.count() !== 0) {
                const name = pointed(file.rows.words.key(data.name.position));
                const owner = name === null ? null : spaces.lookup(name.space);
                if (name !== null && owner !== null) {
                    this.use(owners.at(owner), name.name);
                }
            }
        }
    }

    // The addresses without an answer, in the order of the first places that ask.
    open(discovery: Discovery, paths: ModulePaths, catalog: Catalog): List<WantedModule> {
        const count = discovery.waitingCount();
        const order = new OrderedPositions(count, (left, right) =>
            compareSpans(this.request(discovery.waitingAt(left)).site, this.request(discovery.waitingAt(right)).site),
        );
        let result = createList<WantedModule>();
        let position: uint32 = 0;
        while (position < count) {
            const module = this.request(discovery.waitingAt(order.at(position))).site.key();
            const file = catalog.find(module);
            // An ambient module is wanted where the caller has said it.
            const units = file === null ? null : catalog.offsets(file);
            while (position < count) {
                const id = discovery.waitingAt(order.at(position));
                const request = this.request(id);
                const site = request.site;
                if (site.key().compare(module) !== 0) {
                    break;
                }
                const names = this.ambient(discovery, id)
                    ? this.candidateNames(paths.row(id).owner, request.names)
                    : sorted(request.names);
                const extent =
                    units === null ? new Extent(site.start(), site.end()) : units.extent(site.start(), site.end());
                appendRow(result, new WantedModule(paths.row(id), request.specifier, move(names), site, extent));
                position += 1;
            }
        }
        return move(result);
    }

    private ambient(discovery: Discovery, id: AddressId): boolean {
        for (let position: uint32 = 0; position < discovery.ambientCount(); position += 1) {
            const address = discovery.ambientAt(position).address;
            if (address !== null && address.same(id)) {
                return true;
            }
        }
        return false;
    }

    // Ask for unresolved names of this package together with its explicit requests.
    private candidateNames(owner: string, imported: TextIndex): List<string> {
        const position = this.package(owner);
        if (position === null) {
            throw new Error("Unread package");
        }
        let names = new TextIndex(0xffff_ffff);
        for (let word: uint32 = 0; word < imported.count(); word += 1) {
            names.intern(imported.key(word));
        }
        const candidates: borrow<Candidates> = rowAt(this.candidates, position);
        for (let word: uint32 = 0; word < candidates.names.count(); word += 1) {
            names.intern(candidates.names.key(word));
        }
        return sorted(names);
    }

    private request(id: AddressId): borrow<Request, this> {
        return rowAt(this.rows, this.slots.at(id.position) - 1);
    }
    // Before native descriptions, collect dot names and named members of source
    // declare classes, including uncalled constructors, methods, statics and fields.
    // Return one sorted set. Binding resolution belongs to the later signature check.
    spelled(): List<string> {
        return sorted(this.members);
    }
}
