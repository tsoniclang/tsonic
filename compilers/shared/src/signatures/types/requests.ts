import { type NodeList, type NodeId, type Node } from "../../syntax/nodes/node.js";
import {
    is,
    type borrow,
    Error,
    invalidRange,
    move,
    type ImplicitlyCopyable,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { type Syntax } from "../../syntax/tree/tree.js";
import { sequenceEntries, sequenceRecordField } from "../../syntax/tokens/declaration-roles.js";
import {
    TypeSequence,
    TypeApplication,
    GroupedType,
    IntersectionType,
    FunctionType,
} from "../../syntax/nodes/type-syntax.js";
import { typeNameRole } from "../../syntax/tokens/leaves.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { Parameter } from "../../syntax/nodes/declaration.js";
import { Parts } from "../../syntax/nodes/parts.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type DeclaredType, TypeBinder } from "../../names/declarations/symbol.js";
import { issueKIND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Types } from "../../types/formation/formation.js";
import { kindVariable } from "../../types/domains/domains.js";
import { type Application, ConstructorUse, Kinds } from "../inputs/kinds.js";
import { isStaticLiteral } from "../inputs/static.js";
import type { AnnotationUse } from "../../platform/vocabulary.js";
import { type TypeId, type TypeList, type TypeRow, Variable } from "../../types/rows/type-rows.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Annotations } from "../inputs/type-syntax.js";

export class AnnotationRole implements ImplicitlyCopyable {
    readonly label: AnnotationUse;

    constructor(label: AnnotationUse) {
        this.label = label;
    }
    same(other: AnnotationRole): boolean {
        return this.label === other.label;
    }
    local(): boolean {
        return this.same(localRole);
    }
    pattern(): boolean {
        return this.same(patternRole);
    }
}

export const localRole = new AnnotationRole("Local");
const patternRole = new AnnotationRole("Pattern");
export const argumentRole = new AnnotationRole("Argument");

export class WrittenRange implements ImplicitlyCopyable {
    readonly root: NodeId;
    readonly end: uint32;
    readonly self: TypeId | null;
    readonly direct: NodeId | null;
    readonly role: AnnotationRole | null;

    static argument(
        syntax: Syntax,
        node: NodeId,
        self: TypeId | null,
        pattern: boolean,
        constructing: boolean,
    ): WrittenRange {
        let direct = node;
        let data = syntax.production(direct);
        while (is<GroupedType>(data)) {
            direct = data.inner.of(direct);
            data = syntax.production(direct);
        }
        const available = !constructing && !pattern && (node.same(direct) || !isStaticLiteral(syntax, direct));
        return new WrittenRange(
            node.position,
            syntax.subtreeEnd(node),
            self,
            available ? direct : null,
            pattern ? patternRole : argumentRole,
        );
    }

    constructor(start: uint32, end: uint32, self: TypeId | null, direct: NodeId | null, role: AnnotationRole | null) {
        this.root = new Id<Node>(start);
        this.end = end;
        this.self = self;
        this.direct = direct;
        this.role = role;
    }

    // The pattern of an input that begins here. It has no types of its own.
    pattern(syntax: Syntax): NodeId | null {
        const data = syntax.production(this.root);
        const name = is<Parameter>(data) ? data.name.of(this.root) : null;
        return name !== null && is<Parts>(syntax.production(name)) ? name : null;
    }
}

export class BodyAnnotation implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly written: WrittenRange;
    readonly first: uint32;
    readonly count: uint32;
    readonly applicationsEnd: uint32;

    constructor(position: uint32, written: WrittenRange, first: uint32, count: uint32, end: uint32) {
        this.position = position;
        this.written = written;
        this.applicationsEnd = end;
        this.first = first;
        this.count = count;
    }
}

export class Requests {
    private delayed: List<BodyAnnotation>;
    private held: List<Application | ConstructorUse>;
    private byRoot: PairIndex;
    private active: Uint32Vector;
    inputs: NodeList;

    constructor() {
        this.delayed = createList<BodyAnnotation>();
        this.held = createList<Application | ConstructorUse>();
        this.byRoot = new PairIndex();
        this.active = new Uint32Vector(0xffff_ffff);
        this.inputs = new IdList<Node>();
    }

    delay(
        this: mut<Requests>,
        written: WrittenRange,
        first: uint32,
        count: uint32,
        applications: mut<List<Application | ConstructorUse>>,
        start: uint32,
    ): void {
        if (written.role === null) {
            throw new Error("Missing delayed annotation role");
        }
        const position = rowCount(this.delayed);
        if (this.byRoot.insert(written.root.position, 0, position) !== null) {
            throw new Error("Duplicate delayed annotation");
        }
        // Store each suffix backwards so moving it needs no intermediate list.
        while (rowCount(applications) > start) {
            appendRow(this.held, popRow(applications));
        }
        appendRow(this.delayed, new BodyAnnotation(position, written, first, count, rowCount(this.held)));
    }

    applications(range: BodyAnnotation): List<Application | ConstructorUse> {
        let ordered = createList<Application | ConstructorUse>();
        const start: uint32 = range.position === 0 ? 0 : rowAt(this.delayed, range.position - 1).applicationsEnd;
        for (let end = range.applicationsEnd; end > start; end -= 1) {
            appendRow(ordered, rowAt(this.held, end - 1));
        }
        return move(ordered);
    }

    deferred(root: NodeId): BodyAnnotation | null {
        const index = this.byRoot.lookup(root.position, 0);
        return index === null ? null : rowAt(this.delayed, index);
    }

    input(range: BodyAnnotation, slot: uint32): NodeId {
        if (slot >= range.count) {
            invalidRange("Invalid annotation input");
        }
        return this.inputs.at(range.first + slot);
    }

    mark(): uint32 {
        return this.active.count();
    }

    rewind(this: mut<Requests>, mark: uint32, annotations: mut<Annotations>, types: mut<Types>): void {
        if (mark > this.active.count()) {
            throw new Error("Missing annotation mark");
        }
        while (this.active.count() > mark) {
            const range = rowAt(this.delayed, this.active.pop()).written;
            annotations.forget(range.root.position, range.end);
            types.layouts.reopen(range.root.position, range.end);
        }
    }

    open(this: mut<Requests>, range: BodyAnnotation): void {
        this.active.append(range.position);
    }
}

export class Preparation {
    private readonly bindings: borrow<Bindings, bindings>;
    private annotations: mut<Annotations, annotations>;
    private kinds: mut<Kinds, kinds>;

    constructor(bindings: Bindings, annotations: mut<Annotations>, kinds: mut<Kinds>) {
        this.bindings = bindings;
        this.annotations = annotations;
        this.kinds = kinds;
    }

    prepare(
        this: mut<Preparation>,
        written: WrittenRange,
        types: Types,
        inputs: mut<NodeList>,
        reports: mut<Reports>,
    ): boolean {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        const start = written.root.position;
        const end = written.end;
        const role = written.role;
        if (role !== null && role.local()) {
            this.annotations.loans.authorize(bindings, written.root, false);
        }
        const pattern = written.pattern(syntax);
        for (let index = start; index < end; index += 1) {
            if (pattern !== null && pattern.position === index) {
                index = syntax.subtreeEnd(pattern);
            }
            const input = new Id<Node>(index);
            if (bindings.originTerm(input)) {
                continue;
            }
            const form = syntax.production(input);
            if (role !== null && bindings.computedExtent(input)) {
                inputs.append(input);
                index = syntax.subtreeEnd(input) - 1;
            } else if (
                role !== null &&
                is<Identifier>(form) &&
                form.role.same(typeNameRole) &&
                bindings.staticInput(input) !== null
            ) {
                inputs.append(input);
            } else if (is<Parameter>(form)) {
                this.annotations.authorize(bindings, input);
            } else if (is<TypeSequence>(form) && form.role.same(sequenceEntries)) {
                reports.report(Finding.plain(issueKIND01, syntax.span(input), null));
                return false;
            } else if (is<TypeSequence>(form) && form.role.same(sequenceRecordField)) {
                this.annotations.loans.authorize(bindings, syntax.child(input, 1), false);
            } else if (is<IntersectionType>(form) && !this.kinds.condition(input)) {
                this.kinds.qualify(syntax, input);
            } else if (is<FunctionType>(form)) {
                this.annotations.loans.authorize(bindings, form.result.of(input), true);
            } else if (is<Identifier>(form) && form.role.same(typeNameRole)) {
                // An unadorned name may consume a full list of defaults.
                const family = bindings.sourceType(input);
                if (is<DeclaredType>(family) && !this.kinds.expect(syntax, types, input, family.owner, reports)) {
                    return false;
                }
            } else if (is<TypeApplication>(form)) {
                const family = bindings.sourceType(form.head.of(input));
                if (is<DeclaredType>(family) && !this.kinds.expect(syntax, types, input, family.owner, reports)) {
                    return false;
                }
                const constructor = is<TypeBinder>(family) ? this.annotations.get(family.declaration.site) : null;
                if (!is<TypeBinder>(family) || constructor === null) {
                    continue;
                }
                const parameter = types.kind(constructor).same(kindVariable)
                    ? types.variable(constructor)
                    : new Variable(family.declaration.owner, family.position, false);
                const use = new ConstructorUse(input, family.declaration.site, parameter);
                if (!this.kinds.apply(syntax, types, use, constructor, reports)) {
                    return false;
                }
            }
        }
        return true;
    }
}

export class SignatureWork {
    requests: Requests;
    items: TypeList;
    kinds: Kinds;

    constructor() {
        this.requests = new Requests();
        this.items = new IdList<TypeRow>();
        this.kinds = new Kinds();
    }
}
