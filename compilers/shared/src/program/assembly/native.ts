import type { ExternalKey } from "../../core/storage/key.js";
import { Refinement, type TypeRow } from "../../types/rows/type-rows.js";
import { BodyList } from "../rows/body-list.js";
import { Outside } from "../types/outside.js";
import { TypeContents } from "../types/type-contents.js";
import { Id } from "../../base/identity/id.js";
// A source contract belongs to the written declaration. A binding names a separate reader declaration.
import { appendNumber } from "../../base/text/digits.js";
import { issueATTR02, issueEXTERNAL02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import type { Program } from "../rows/program.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { ForeignFact, RuntimeRole } from "../../source/facts.js";
import { Item, ItemPlace, itemMember, itemType, itemWhole } from "../../source/items.js";
import { Constructor, externalOperation, Field, Routine } from "../../syntax/nodes/declaration.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { externalClass, Identifier } from "../../syntax/nodes/production.js";
import { Evidence } from "./native-evidence.js";
import type { Request } from "./requests.js";

function identifier(bindings: Bindings, site: NodeId): string {
    const span = bindings.syntax().span(site);
    let text = createText();
    appendText(text, "source:");
    appendText(text, span.key().instance);
    appendText(text, "/");
    appendText(text, span.key().module);
    appendText(text, "#");
    appendNumber(text, span.start());
    return finishText(text);
}

function allowed(bindings: Bindings, id: DeclarationId, item: Item, reference: NodeId | null): boolean {
    const syntax = bindings.syntax();
    const site = bindings.definition(id);
    const data = syntax.production(site);
    if (syntax.fileOf(site).parsed.unit().described()) {
        return false;
    }
    if (is<Constructor | Routine>(data) && !externalOperation(data)) {
        if (reference !== null || item.obligation() === null) {
            return false;
        }
        return (
            is<Constructor>(data) ||
            (data.modifiers.decorator === null && is<Identifier>(syntax.production(data.name.of(site))))
        );
    }
    if (!externalClass(data) && !is<Routine | Constructor | Field>(data)) {
        return false;
    }
    const parent = bindings.parent(id);
    if (parent !== null && !externalClass(syntax.production(bindings.definition(parent)))) {
        return false;
    }
    if (reference === null) {
        return true;
    }
    if (parent !== null) {
        return false;
    }
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        if (is<RuntimeRole | ForeignFact>(item.at(i).fact)) {
            return false;
        }
    }
    return true;
}

function install(
    bindings: mut<Bindings>,
    list: List<Request>,
    first: uint32,
    end: uint32,
    reports: mut<Reports>,
): boolean {
    const request = rowAt(list, first);
    const id = request.subject.declaration;
    const site = bindings.definition(id);
    const name = spelling(bindings.syntax(), bindings.nameNode(id));
    const form =
        bindings.parent(id) !== null
            ? itemMember
            : externalClass(bindings.syntax().production(site))
              ? itemType
              : itemWhole;
    const key = bindings.syntax().span(site).key();
    let item = new Item(identifier(bindings, site), key, name, name, new ItemPlace(null, form));
    const file = bindings.syntax().fileOf(site);
    let reference: NodeId | null = null;
    let computation: NodeId | null = null;
    let device: NodeId | null = null;
    if (
        first + 1 !== end ||
        !file.parsed.readSystem(site.position - file.start, request.node.position - file.start, item)
    ) {
        let evidence = new Evidence(file.parsed, reports, item);
        for (let i = first; i < end; i += 1) {
            const entry = rowAt(list, i);
            if (!evidence.read(entry.node.position - file.start, entry.subject.parameter)) {
                return false;
            }
        }
        if (evidence.comptimeBody !== null) {
            computation = new Id<Node>(file.start + evidence.comptimeBody);
        }
        if (evidence.deviceBody !== null) {
            device = new Id<Node>(file.start + evidence.deviceBody);
        }
        const local = evidence.binding;
        if (local !== null) {
            reference = new Id<Node>(file.start + local);
        }
    }
    if (computation !== null || device !== null) {
        const operation = bindings.syntax().production(site);
        if (
            !is<Routine>(operation) ||
            !externalOperation(operation) ||
            (computation !== null && (bindings.parent(id) !== null || !bindings.bindBody(id, computation, false))) ||
            (device !== null && (bindings.parent(id) === null || !bindings.bindBody(id, device, true)))
        ) {
            reports.report(
                Finding.plain(issueEXTERNAL02, bindings.syntax().span(request.node), bindings.syntax().span(site)),
            );
            return false;
        }
    }
    if (!allowed(bindings, id, item, reference)) {
        reports.report(
            Finding.plain(issueEXTERNAL02, bindings.syntax().span(request.node), bindings.syntax().span(site)),
        );
        return false;
    }
    if (bindings.attach(id, move(item), reference)) {
        return true;
    }
    reports.report(Finding.plain(issueATTR02, bindings.syntax().span(request.node), bindings.syntax().span(site)));
    return false;
}

export function checkSupplies(program: Program, bindings: Bindings, reports: mut<Reports>): boolean {
    if (!program.types.hasRefinements()) {
        return true;
    }
    const contents = new TypeContents(program);
    const outside = new Outside(program, new BodyList(program), contents, null);
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const shape = program.types.at(type).shape;
        if (!is<Refinement>(shape) || !outside.supplies(type)) {
            continue;
        }
        const predicate = bindings.syntax().span(bindings.nameNode(shape.call.target));
        for (let j: uint32 = 0; j < program.externals(); j += 1) {
            const external = program.external(new Id<ExternalKey>(j));
            if (external.signature.result.same(type)) {
                reports.report(Finding.plain(issueEXTERNAL02, bindings.syntax().span(external.origin.node), predicate));
                return false;
            }
        }
        reports.report(Finding.plain(issueEXTERNAL02, predicate, null));
        return false;
    }
    return true;
}

export function admitNative(bindings: mut<Bindings>, list: List<Request>, reports: mut<Reports>): boolean {
    let first: uint32 = 0;
    const count = rowCount(list);
    while (first < count) {
        const owner = rowAt(list, first).subject.declaration;
        let end = first + 1;
        while (end < count && rowAt(list, end).subject.declaration.same(owner)) {
            end += 1;
        }
        if (!install(bindings, list, first, end, reports)) {
            return false;
        }
        first = end;
    }
    return true;
}
