import { PairIndex } from "../../base/identity/pair-index.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { Assumption } from "../../types/formation/bounds.js";
import { Equation } from "../../types/formation/equations.js";
import { typeParameterCount } from "../../names/bindings/inputs.js";
import { move, is, type mut, type uint32, type ImplicitlyCopyable, Error } from "../../platform/core.js";
import { ConditionalType, Inferred } from "../../syntax/nodes/type-syntax.js";
import { IdList } from "../../base/identity/list.js";
import { Equal, type TypeRange, type TypeId, type TypeList, type TypeRow } from "../../types/rows/type-rows.js";
import { Id } from "../../base/identity/id.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { NodeId, Node } from "../../syntax/nodes/node.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Types } from "../../types/formation/formation.js";
import { Kinds } from "../inputs/kinds.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { Annotations } from "../inputs/type-syntax.js";
import { nameId, type DeclarationId } from "../../names/declarations/declaration.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { TypeAlias } from "../../syntax/nodes/declaration.js";

function initial(types: mut<Types>, id: DeclarationId, count: uint32): TypeList {
    let inputs = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < count; i += 1) {
        inputs.append(types.parameter(id, i));
    }
    return move(inputs);
}

function choice(types: mut<Types>, owner: DeclarationId, inputs: TypeList): TypeId {
    const domain = types.list(inputs);
    const head = types.equation(owner, domain);
    return types.application(head, inputs);
}

export function reserveAlias(
    bindings: Bindings,
    owner: DeclarationId,
    types: mut<Types>,
    annotations: mut<Annotations>,
): void {
    const syntax = bindings.syntax();
    const definition = bindings.definition(owner);
    const alias = syntax.production(definition);
    if (is<TypeAlias>(alias) && is<ConditionalType>(syntax.production(alias.target.of(definition)))) {
        const inputs = initial(types, owner, typeParameterCount(syntax, definition));
        annotations.assign(definition, choice(types, owner, inputs));
    }
}

class Arm implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly application: TypeId;
    readonly captures: TypeRange;
    readonly width: uint32;

    constructor(node: NodeId, application: TypeId, captures: TypeRange, width: uint32) {
        this.node = node;
        this.application = application;
        this.captures = captures;
        this.width = width;
    }
}

export class Choices {
    private rows: List<Arm>;
    private boundaries: PairIndex;
    private next: uint32;
    private owner: DeclarationId;

    constructor(owner: DeclarationId, width: uint32) {
        this.rows = createList<Arm>();
        this.boundaries = new PairIndex();
        this.next = width;
        this.owner = owner;
    }

    private capture(
        this: mut<Choices>,
        syntax: Syntax,
        condition: NodeId,
        types: mut<Types>,
        annotations: mut<Annotations>,
        kinds: mut<Kinds>,
    ): TypeRange {
        let captures = new IdList<TypeRow>();
        let known = new PairIndex();
        kinds.expectCondition(syntax, condition);
        for (let i = condition.position; i < syntax.subtreeEnd(condition); i += 1) {
            const site = new Id<Node>(i);
            const data = syntax.production(site);
            if (is<Inferred>(data)) {
                const name = data.name.of(site);
                const previous = known.insert(nameId(syntax, name).position, 0, this.next);
                const variable = types.parameter(this.owner, previous ?? this.next);
                if (previous === null) {
                    captures.append(variable);
                    this.next += 1;
                }
                annotations.assign(name, variable);
                annotations.assign(site, kinds.condition(site) ? types.predicate(new Equal(variable)) : variable);
                if (data.restriction !== null) {
                    kinds.expectCondition(syntax, data.restriction.of(site));
                }
            }
        }
        return types.list(captures);
    }

    prepare(
        this: mut<Choices>,
        syntax: Syntax,
        root: NodeId,
        types: mut<Types>,
        annotations: mut<Annotations>,
        kinds: mut<Kinds>,
    ): void {
        const definition = syntax.definition(this.owner.position);
        let visible = initial(types, this.owner, typeParameterCount(syntax, definition));
        for (let i = root.position; i < syntax.subtreeEnd(root); i += 1) {
            const site = new Id<Node>(i);
            const data = syntax.production(site);
            const yes = this.boundaries.lookup(i, 0);
            if (yes !== null) {
                const captures: TypeRange = rowAt(this.rows, yes).captures;
                for (let j: uint32 = 0; j < captures.count; j += 1) {
                    visible.append(types.argument(captures, j));
                }
            }
            const no = this.boundaries.lookup(i, 1);
            if (no !== null) {
                visible.truncate(rowAt(this.rows, no).width);
            }
            if (!is<ConditionalType>(data)) {
                continue;
            }
            const prior = no === null ? null : rowAt(this.rows, no).application;
            const reserved = site.same(root) ? annotations.get(definition) : prior;
            const application = reserved ?? choice(types, this.owner, visible);
            const captures = this.capture(syntax, data.condition.of(site), types, annotations, kinds);
            const next = rowCount(this.rows);
            this.boundaries.insert(data.yes.of(site).position, 0, next);
            this.boundaries.insert(data.no.of(site).position, 1, next);
            appendRow(this.rows, new Arm(site, application, captures, visible.count()));
            annotations.assign(site, application);
        }
    }

    finish(
        syntax: Syntax,
        types: mut<Types>,
        annotations: Annotations,
        substitutions: mut<Substitutions>,
        reports: mut<Reports>,
    ): boolean {
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            const arm: Arm = rowAt(this.rows, i);
            const site = arm.node;
            const data = syntax.production(site);
            if (!is<ConditionalType>(data)) {
                throw new Error("Expected conditional type");
            }
            const test = data.condition.of(site);
            const subject = annotations.get(data.subject.of(site));
            const predicate = annotations.get(test);
            const result = annotations.get(data.yes.of(site));
            if (subject === null || predicate === null || result === null) {
                return false;
            }
            const head = types.applicationHead(arm.application);
            const applied = substitutions.relative(types, subject, predicate, syntax.span(test), reports);
            if (applied === null) {
                return false;
            }
            types.equations.append(head, new Equation(subject, applied, arm.captures, result, site));
            const no = data.no.of(site);
            if (!is<ConditionalType>(syntax.production(no))) {
                const fallback = annotations.get(no);
                if (fallback === null) {
                    return false;
                }
                types.equations.finish(head, fallback);
            }
            for (let j = test.position; j < syntax.subtreeEnd(test); j += 1) {
                const node = new Id<Node>(j);
                const pattern = syntax.production(node);
                if (is<Inferred>(pattern) && pattern.restriction !== null) {
                    const entry = annotations.get(pattern.name.of(node));
                    const bound = pattern.restriction.of(node);
                    const condition = annotations.get(bound);
                    if (entry === null || condition === null) {
                        return false;
                    }
                    const required = substitutions.relative(types, entry, condition, syntax.span(bound), reports);
                    if (required === null) {
                        return false;
                    }
                    types.bounds.assume(entry, new Assumption(required, bound));
                }
            }
        }
        return true;
    }
}
