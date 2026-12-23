import { Id } from "../base/id.js";
import { OrderedPositions } from "../base/order.js";
import { TextIndex } from "../base/text-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Discovery } from "../names/discovery.js";
import { pointed } from "../names/declaration.js";
import type { Address, AddressId, ModulePaths } from "../names/paths.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { compareText } from "../platform/strings.js";
import { ModuleKey } from "../source/project.js";
import { compareSpans, type Span } from "../source/span.js";
import { Link, ModuleList } from "../syntax/declaration.js";
import { namespaceLink } from "../syntax/declaration-roles.js";
import { Member } from "../syntax/expression.js";
import type { ParsedFile } from "../syntax/file.js";
import { Identifier } from "../syntax/production.js";

// A module that is missing, with the names that are used from it and the first place that asks.
export class WantedModule {
    readonly address: Address;
    readonly specifier: string;
    readonly names: List<string>;
    readonly site: Span;

    constructor(address: Address, specifier: string, names: owned<List<string>>, site: Span) {
        this.address = address;
        this.specifier = specifier;
        this.names = move(names);
        this.site = site;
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
    const order = new OrderedPositions(names.count(), (left, right) => compareText(names.key(left), names.key(right)));
    let result = createList<string>();
    for (let position: uint32 = 0; position < names.count(); position += 1) appendRow(result, names.key(order.at(position)));
    return move(result);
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

    constructor(site: Span, specifier: string) {
        this.site = site;
        this.specifier = specifier;
        this.names = new TextIndex(0xffff_ffff);
    }

    ask(this: mut<Request>, site: Span, specifier: string): void {
        if (compareSpans(site, this.site) >= 0) return;
        this.site = site;
        this.specifier = specifier;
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

    constructor() {
        this.read = 0;
        this.slots = new Uint32Vector(0xffff_ffff);
        this.rows = createList<Request>();
        this.members = new TextIndex(0xffff_ffff);
    }

    collect(this: mut<Requests>, discovery: Discovery): void {
        while (this.read < discovery.fileCount()) {
            const position = this.read;
            this.scan(discovery, position);
            this.read = position + 1;
        }
    }

    private slot(this: mut<Requests>, id: AddressId, site: Span, specifier: string): uint32 {
        while (this.slots.count() <= id.position) this.slots.append(0);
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
            if (!is<ModuleList>(data) || data.path === null) continue;
            const request = discovery.request(position, path);
            const site = file.pathSpan(path);
            const specifier = file.pathText(path);
            path += 1;
            if (request === null || is<Id<ModuleKey>>(request)) continue;
            const row = this.slot(request, site, specifier);
            for (let slot: uint32 = 0; slot < data.links.count; slot += 1) {
                const node = file.rows.child(item, data.links.first + slot);
                if (!discovery.follows(position, data, node)) continue;
                const link = file.rows.production(node);
                if (!is<Link>(link)) throw new Error("Expected a module link");
                const name = identifier(file, node + link.name.offset);
                if (name === null) throw new Error("Expected the name of a link");
                if (!link.role.same(namespaceLink)) this.use(row, name);
                else if (spaces.lookup(name) === null) {
                    spaces.intern(name);
                    owners.append(row);
                }
            }
        }
        this.behindPoints(file, spaces, owners);
    }

    private behindPoints(this: mut<Requests>, file: ParsedFile, spaces: TextIndex, owners: Uint32Vector): void {
        for (let node: uint32 = 0; node < file.count(); node += 1) {
            const data = file.rows.production(node);
            if (is<Member>(data)) {
                const name = identifier(file, node + data.name.offset);
                if (name === null) continue;
                this.members.intern(name);
                const space = identifier(file, node + data.receiver.offset);
                const owner = space === null ? null : spaces.lookup(space);
                if (owner !== null) this.use(owners.at(owner), name);
            } else if (is<Identifier>(data) && spaces.count() !== 0) {
                const name = pointed(file.rows.words.key(data.name.position));
                const owner = name === null ? null : spaces.lookup(name.space);
                if (name !== null && owner !== null) this.use(owners.at(owner), name.name);
            }
        }
    }

    // The addresses without an answer, in the order of the first places that ask.
    open(discovery: Discovery, paths: ModulePaths): List<WantedModule> {
        const count = discovery.waitingCount();
        const order = new OrderedPositions(count, (left, right) =>
            compareSpans(this.request(discovery.waitingAt(left)).site, this.request(discovery.waitingAt(right)).site));
        let result = createList<WantedModule>();
        for (let position: uint32 = 0; position < count; position += 1) {
            const id = discovery.waitingAt(order.at(position));
            const request = this.request(id);
            appendRow(result, new WantedModule(paths.row(id), request.specifier, sorted(request.names), request.site));
        }
        return move(result);
    }

    private request(id: AddressId): borrow<Request, this> { return rowAt(this.rows, this.slots.at(id.position) - 1); }
    spelled(): List<string> { return sorted(this.members); }
}
