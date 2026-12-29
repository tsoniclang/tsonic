import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { chargeDependency } from "../../diagnostics/dimensions.js";
import {
    issueBIND01,
    issueENTRY01,
    issueENTRY02,
    issueENTRY03,
    issueENTRY04,
    issueENTRY05,
} from "../../diagnostics/codes.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { parameters } from "../../names/bindings/inputs.js";
import { bodyOf } from "../../names/bindings/locals.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { ClassValue, ConstantValue, DeclaredType, Family } from "../../names/declarations/symbol.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import type { Span } from "../../source/span.js";
import { ModuleConstant } from "../../syntax/nodes/declaration.js";
import {
    constructorNameRole,
    decoratorNameRole,
    operatorBaseName,
    typeHeadName,
    typeNameRole,
    valueNameRole,
} from "../../syntax/tokens/leaves.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { Parts } from "../../syntax/nodes/parts.js";
import { Identifier } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";

// What a finding reaches. The header of a declaration includes the value of a constant.
const wrongBody: uint32 = 1;
const wrongHeader: uint32 = 2;
const nothing: uint32 = 0xffff_ffff;

// `user` mentions a declaration, in its header or only in its body.
class Mention implements ImplicitlyCopyable {
    readonly user: DeclarationId;
    readonly header: boolean;
    readonly next: uint32;

    constructor(user: DeclarationId, header: boolean, next: uint32) {
        this.user = user;
        this.header = header;
        this.next = next;
    }
}

function covers(outer: Span, inner: Span): boolean {
    return outer.key().compare(inner.key()) === 0 && outer.start() <= inner.start() && inner.end() <= outer.end();
}

// The innermost declaration around a span. The last one of its file that starts before it is this one or a member of it.
function around(bindings: Bindings, span: Span, reports: mut<Reports>): DeclarationId | null {
    const syntax = bindings.syntax();
    const file = syntax.find(span.key());
    if (file === null) {
        return null;
    }
    const start = syntax.firstDefinition(file);
    let first = start;
    let limit = syntax.firstDefinition(file + 1);
    while (first < limit) {
        if (!reports.admitWork(chargeDependency, 1, span)) {
            return null;
        }
        const width = limit - first;
        const middle = first + (width - (width % 2)) / 2;
        if (syntax.span(syntax.definition(middle)).start() <= span.start()) {
            first = middle + 1;
        } else {
            limit = middle;
        }
    }
    let position: uint32 | null = first === start ? null : bindings.whole(bindings.declarationAt(first - 1)).position;
    while (position !== null) {
        if (covers(syntax.span(syntax.definition(position)), span)) {
            return bindings.declarationAt(position);
        }
        position = syntax.containingDeclaration(position);
    }
    return null;
}

// Whether the span is in a pattern of an input. The body takes the parts, so it has such a finding.
function inPattern(syntax: Syntax, definition: NodeId, span: Span): boolean {
    const inputs = parameters(syntax, definition);
    if (inputs === null) {
        return false;
    }
    for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
        const name = syntax.child(syntax.child(definition, inputs.first + slot), 0);
        if (hasParts(syntax, name) && covers(syntax.span(name), span)) {
            return true;
        }
    }
    return false;
}

// Which declarations can be relied on after a finding.
export class Intact {
    private levels: Uint32Vector;
    // 1 for a body that is not checked.
    private blocked: Uint32Vector;
    private latest: Uint32Vector;
    private mentions: List<Mention>;
    private work: IdList<Declaration>;

    private constructor(count: uint32) {
        this.levels = new Uint32Vector(count);
        this.blocked = new Uint32Vector(count);
        this.latest = new Uint32Vector(count);
        this.mentions = createList<Mention>();
        this.work = new IdList<Declaration>();
        for (let i: uint32 = 0; i < count; i += 1) {
            this.levels.append(0);
            this.blocked.append(0);
            this.latest.append(nothing);
        }
    }

    // The declaration, and everything that its code can reach.
    whole(id: DeclarationId): boolean {
        return this.levels.at(id.position) === 0;
    }
    body(id: DeclarationId): boolean {
        return this.blocked.at(id.position) === 0;
    }

    private refuse(this: mut<Intact>, id: DeclarationId, level: uint32): void {
        if (this.levels.at(id.position) >= level) {
            return;
        }
        this.levels.replace(id.position, level);
        this.work.append(id);
    }

    private mention(this: mut<Intact>, used: DeclarationId, user: DeclarationId, header: boolean): void {
        const next = this.latest.at(used.position);
        this.latest.replace(used.position, rowCount(this.mentions));
        appendRow(this.mentions, new Mention(user, header, next));
    }

    // A type name without a declaration has the finding at an import, or here.
    private typeName(this: mut<Intact>, bindings: Bindings, id: DeclarationId, node: NodeId, header: boolean): void {
        if (bindings.originTerm(node)) {
            return;
        }
        const target = bindings.typeTarget(node);
        if (is<DeclaredType>(target)) {
            this.mention(target.owner, id, header);
        }
        if (target !== null) {
            return;
        }
        const source = bindings.inputSource(node);
        if (is<ConstantValue>(source)) {
            this.mention(source.owner, id, header);
        }
        if (source !== null || bindings.wildcardOwner(node) !== null) {
            return;
        }
        this.blocked.replace(id.position, 1);
        this.refuse(id, header ? wrongHeader : wrongBody);
    }

    private valueName(this: mut<Intact>, bindings: Bindings, id: DeclarationId, node: NodeId, header: boolean): void {
        const value = bindings.value(node);
        if (is<ConstantValue>(value)) {
            this.mention(value.owner, id, header);
        } else if (is<ClassValue>(value)) {
            this.mention(value.owner, id, header);
        } else if (is<Family>(value)) {
            for (let i: uint32 = 0; i < value.count(); i += 1) {
                this.mention(bindings.overload(value, i), id, header);
            }
        }
    }

    private names(this: mut<Intact>, bindings: Bindings, id: DeclarationId, reports: mut<Reports>): void {
        const syntax = bindings.syntax();
        const whole = bindings.whole(id);
        if (!whole.same(id)) {
            this.mention(whole, id, true);
            return;
        }
        const definition = bindings.definition(id);
        const body = bodyOf(syntax, definition);
        const parent = bindings.parent(id);
        if (parent !== null) {
            this.mention(id, parent, true);
            this.mention(parent, id, false);
        }
        const member = id.position + 1;
        const nested = member < bindings.count() && syntax.belongsTo(member, id.position);
        const end = nested ? syntax.definition(member).position : bindings.extent(id);
        if (!reports.admitWork(chargeDependency, end - definition.position, syntax.span(definition))) {
            return;
        }
        let inner: uint32 = body === null ? end : body.position;
        for (let position = definition.position; position < end; position += 1) {
            const node = new Id<Node>(position);
            const data = syntax.production(node);
            const parts = body !== null && position < body.position && is<Parts>(data);
            if (parts) {
                inner = position;
            } else if (body !== null && inner < body.position && position >= syntax.subtreeEnd(new Id<Node>(inner))) {
                inner = body.position;
            }
            const header = position < inner;
            if (!is<Identifier>(data)) {
                if (bindings.pointed(node)) {
                    this.valueName(bindings, id, node, header);
                }
                continue;
            }
            const role = data.role;
            if (role.same(typeNameRole) || role.same(typeHeadName)) {
                this.typeName(bindings, id, node, header);
            } else if (
                role.same(valueNameRole) ||
                role.same(constructorNameRole) ||
                role.same(operatorBaseName) ||
                role.same(decoratorNameRole)
            ) {
                this.valueName(bindings, id, node, header);
            }
        }
    }

    // A finding at an import belongs to no declaration.
    private locate(this: mut<Intact>, bindings: Bindings, index: uint32, reports: mut<Reports>): void {
        const syntax = bindings.syntax();
        const span = reports.spanAt(index);
        const found = around(bindings, span, reports);
        if (found === null) {
            return;
        }
        const definition = bindings.definition(found);
        const body = bodyOf(syntax, definition);
        const inside =
            body !== null && (span.start() >= syntax.span(body).start() || inPattern(syntax, definition, span));
        // A published header can still have a finding when a requirement reaches it later.
        // Selection rejects the use of the function, leaving the types of its own body available.
        const code = reports.codeAt(index).name;
        const entry =
            code === issueENTRY01.name ||
            code === issueENTRY02.diagnostic.name ||
            code === issueENTRY03.name ||
            code === issueENTRY04.name ||
            code === issueENTRY05.name;
        const duplicate =
            code === issueBIND01.name && body !== null && covers(syntax.span(bindings.nameNode(found)), span);
        if (inside || (!entry && !duplicate)) {
            this.blocked.replace(found.position, 1);
        }
        this.refuse(found, inside ? wrongBody : wrongHeader);
    }

    private spread(this: mut<Intact>): void {
        while (this.work.count() !== 0) {
            const used = this.work.pop();
            const level = this.levels.at(used.position);
            let position = this.latest.at(used.position);
            while (position !== nothing) {
                const mention: Mention = rowAt(this.mentions, position);
                if (level === wrongHeader) {
                    this.blocked.replace(mention.user.position, 1);
                }
                this.refuse(mention.user, mention.header ? level : wrongBody);
                position = mention.next;
            }
        }
    }

    static after(bindings: Bindings, tasks: HeaderTasks, reports: mut<Reports>): Intact {
        let result = new Intact(bindings.count());
        const syntax = bindings.syntax();
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            const data = syntax.production(bindings.definition(id));
            // An inferred type comes from the value or the body, which has its own findings.
            const part = !bindings.whole(id).same(id);
            const inferred = part || (is<ModuleConstant>(data) && data.annotation === null) || tasks.waitsForResult(id);
            if (!inferred && tasks.at(id) === null) {
                result.refuse(id, wrongHeader);
            }
            result.names(bindings, id, reports);
        }
        const count = reports.findingCount();
        for (let i: uint32 = 0; i < count; i += 1) {
            result.locate(bindings, i, reports);
        }
        result.spread();
        return move(result);
    }
}
