import { IdList } from "../../base/identity/list.js";
import { issueCODE04, issueCODE05 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Id } from "../../base/identity/id.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { ComputedFunction } from "../../syntax/nodes/declaration.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import type { FileTree } from "../../syntax/events/file-tree.js";
import { constructorNameRole, typeHeadName, typeNameRole, valueNameRole } from "../../syntax/tokens/leaves.js";
import type { Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { CoreDeclaration } from "../declarations/core.js";
import { beside, type DeclarationId, nameId, spelling } from "../declarations/declaration.js";
import { typeParameters } from "../bindings/inputs.js";
import type { Bindings } from "./scopes.js";

const missing = "Write one name in < and > for each type that `code` gets.";
const twice = "This name stands twice.";
const taken = "This name has a meaning at this place already.";
const refused = "A text of `code` cannot name this.";

// What a text of `code` sees around its place: the file, and the type parameters of the function and of its class.
export class Surroundings {
    readonly home: uint32;
    // The nodes that declare them, those of the class first.
    readonly binders: NodeList;

    private constructor(home: uint32, binders: owned<NodeList>) {
        this.home = home;
        this.binders = move(binders);
    }

    static of(bindings: Bindings, owner: DeclarationId): Surroundings {
        const syntax = bindings.syntax();
        const definition = bindings.definition(owner);
        const data = syntax.production(definition);
        const parent = beside(data) ? null : bindings.parent(owner);
        const own = typeParameters(syntax, definition);
        const around = parent === null ? null : typeParameters(syntax, bindings.definition(parent));
        let binders = new IdList<Node>();
        for (let slot: uint32 = 0; around !== null && slot < syntax.childCount(around); slot += 1) {
            const binder = syntax.child(around, slot);
            if (own === null || !declares(bindings, own, binder)) {
                binders.append(binder);
            }
        }
        for (let slot: uint32 = 0; own !== null && slot < syntax.childCount(own); slot += 1) {
            binders.append(syntax.child(own, slot));
        }
        return new Surroundings(syntax.unitOf(definition), move(binders));
    }

    names(bindings: Bindings): List<string> {
        const syntax = bindings.syntax();
        let names = createList<string>();
        for (let slot: uint32 = 0; slot < this.binders.count(); slot += 1) {
            appendRow(names, spelling(syntax, syntax.child(this.binders.at(slot), 0)));
        }
        return move(names);
    }

    // The type parameter with this name.
    private binder(bindings: Bindings, label: string): NodeId | null {
        const syntax = bindings.syntax();
        for (let slot: uint32 = 0; slot < this.binders.count(); slot += 1) {
            const name = syntax.child(this.binders.at(slot), 0);
            if (spelling(syntax, name) === label) {
                return name;
            }
        }
        return null;
    }

    // Adds the text, whose list has this number of types. Null after a finding. Then the text can have a declaration, but no
    // header.
    append(
        bindings: mut<Bindings>,
        file: owned<ParsedFile>,
        types: uint32,
        reports: mut<Reports>,
    ): DeclarationId | null {
        if (!this.fits(bindings, file, types, reports)) {
            return null;
        }
        const before = reports.findingCount();
        const first = bindings.syntax().count();
        const id = bindings.append(move(file), this.home, this.binders, reports);
        if (reports.stopped()) {
            return null;
        }
        allowed(bindings, first, reports);
        return reports.findingCount() === before ? id : null;
    }

    // Whether the names in `<…>` can stand for the types.
    private fits(bindings: Bindings, file: ParsedFile, types: uint32, reports: mut<Reports>): boolean {
        const rows: borrow<FileTree> = file.rows;
        const root = rows.child(0, 0);
        const data = rows.production(root);
        if (!is<ComputedFunction>(data)) {
            throw new Error("Expected the arrow of a text");
        }
        const list = data.names === null || data.own === 0 ? root : root + data.names.offset;
        if (data.own !== types) {
            return refuse(rows.span(list), null, missing, reports);
        }
        const before = reports.findingCount();
        for (let slot: uint32 = 0; slot < data.own; slot += 1) {
            const name = rows.child(rows.child(list, slot), 0);
            const label = wordAt(file, name);
            for (let other: uint32 = 0; other < slot; other += 1) {
                const first = rows.child(rows.child(list, other), 0);
                if (wordAt(file, first) === label) {
                    refuse(rows.span(name), rows.span(first), twice, reports);
                }
            }
            const outer = this.binder(bindings, label);
            if (outer !== null) {
                refuse(rows.span(name), bindings.syntax().span(outer), taken, reports);
            } else if (bindings.knows(this.home, label)) {
                refuse(rows.span(name), null, taken, reports);
            }
        }
        return reports.findingCount() === before;
    }
}

function refuse(site: Span, related: Span | null, reason: string, reports: mut<Reports>): boolean {
    reports.report(Finding.hinted(issueCODE05, site, related, reason));
    return false;
}

function wordAt(file: ParsedFile, node: uint32): string {
    const data = file.rows.production(node);
    if (!is<Identifier>(data)) {
        throw new Error("Expected a name");
    }
    return file.rows.words.key(data.name.position);
}

function declares(bindings: Bindings, list: NodeId, binder: NodeId): boolean {
    const syntax = bindings.syntax();
    const name = nameId(syntax, syntax.child(binder, 0));
    for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
        if (nameId(syntax, syntax.child(syntax.child(list, slot), 0)).same(name)) {
            return true;
        }
    }
    return false;
}

function asks(value: CoreDeclaration): boolean {
    return value.isComptimeOperation() || value.isCodeOperation() || value.isQuotedAccess();
}

// Refuses each name of the text that leads to a request to the compiler, and each value without a meaning.
function allowed(bindings: Bindings, first: uint32, reports: mut<Reports>): void {
    const tree = bindings.syntax();
    for (let position = first; position < tree.count(); position += 1) {
        const node = new Id<Node>(position);
        const data = tree.production(node);
        const role = is<Identifier>(data) ? data.role : null;
        const type = role !== null && (role.same(typeNameRole) || role.same(typeHeadName));
        // A name behind that of a module belongs to the whole `n.name`.
        const read =
            role === null ? bindings.pointed(node) : role.same(valueNameRole) || role.same(constructorNameRole);
        if (!type && !read) {
            continue;
        }
        const target = type ? bindings.typeTarget(node) : null;
        const value = type ? null : bindings.value(node);
        const asked =
            (is<CoreDeclaration>(target) && target.isComptimeOperation()) ||
            (is<CoreDeclaration>(value) && asks(value));
        if (asked || bindings.isAst(value)) {
            reports.report(Finding.hinted(issueCODE04, tree.span(node), null, refused));
        } else if (!type && value === null) {
            bindings.requireValue(node, reports);
        }
        if (reports.stopped()) {
            return;
        }
    }
}
