import type { CoreCatalog } from "../declarations/core.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { issueBIND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import {
    Error,
    is,
    invalidRange,
    type ImplicitlyCopyable,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, replaceRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { Constructor, Contract, Field, OperatorKey, Routine, TypeAlias } from "../../syntax/nodes/declaration.js";
import { contractInterface, routineRequirement } from "../../syntax/tokens/declaration-roles.js";
import type { NameId, NodeId } from "../../syntax/nodes/node.js";
import type { SlotOperator } from "../../syntax/tokens/operators.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import {
    beside,
    Declaration,
    type DeclarationId,
    definitionName,
    nameId,
    spelling,
} from "../declarations/declaration.js";
import { hasParts } from "../declarations/destructuring.js";
import { Heads } from "./heads.js";
import { DeclaredType, Families, Family } from "../declarations/symbol.js";

export class OperatorGroup implements ImplicitlyCopyable {
    readonly slot: SlotOperator;
    readonly family: Family;

    constructor(slot: SlotOperator, family: Family) {
        this.slot = slot;
        this.family = family;
    }
}

export class Operators {
    private groups: List<OperatorGroup>;
    private byOwner: PairIndex;
    private byMethod: PairIndex;

    constructor() {
        this.groups = createList<OperatorGroup>();
        this.byOwner = new PairIndex();
        this.byMethod = new PairIndex();
    }

    register(
        this: mut<Operators>,
        heads: mut<Heads>,
        owner: DeclarationId,
        method: DeclarationId,
        slot: SlotOperator,
    ): void {
        const next = rowCount(this.groups);
        const known = this.byOwner.insert(owner.position, slot.position, next);
        if (known === null) {
            appendRow(this.groups, new OperatorGroup(slot, Family.single(method)));
        } else {
            const family = heads.families.extend(rowAt(this.groups, known).family, method);
            replaceRow(this.groups, known, new OperatorGroup(slot, family));
        }
        this.byMethod.insert(method.position, 0, known ?? next);
    }

    method(id: DeclarationId): OperatorGroup | null {
        const index = this.byMethod.lookup(id.position, 0);
        return index === null ? null : rowAt(this.groups, index);
    }

    family(owner: DeclarationId, operator: SlotOperator): Family | null {
        const index = this.byOwner.lookup(owner.position, operator.position);
        return index === null ? null : rowAt(this.groups, index).family;
    }
}

function restricted(syntax: Syntax, id: DeclarationId): boolean {
    const data = syntax.production(syntax.definition(id.position));
    if (is<Field>(data)) {
        return data.restricted;
    }
    return is<Constructor>(data) ? data.restricted : is<Routine>(data) && data.modifiers.restricted;
}

// An interface has one method for each name, and a hook has its name for itself.
function overloadable(syntax: Syntax, position: uint32): boolean {
    const data = syntax.production(syntax.definition(position));
    return (
        is<Constructor>(data) ||
        (is<Routine>(data) && !data.modifiers.role.same(routineRequirement) && data.modifiers.decorator === null)
    );
}

// Field positions are relative to the declaring class. Methods and
// constructors never occupy storage and cannot change a field's position.
export class Members {
    private constructors: PairIndex;
    private instances: PairIndex;
    private statics: PairIndex;
    private fields: PairIndex;
    private counts: Uint32Vector;
    private slots: PairIndex;
    // The constructors of a class, and the members that share a name, by each of them.
    private groups: PairIndex;
    // The public ones of them, by the group.
    private open: PairIndex;
    private families: List<Family>;

    constructor() {
        this.constructors = new PairIndex();
        this.open = new PairIndex();
        this.instances = new PairIndex();
        this.statics = new PairIndex();
        this.fields = new PairIndex();
        this.counts = new Uint32Vector(0xffff_ffff);
        this.slots = new PairIndex();
        this.groups = new PairIndex();
        this.families = createList<Family>();
    }

    family(id: DeclarationId): Family {
        const group = this.groups.lookup(id.position, 0);
        return group === null ? Family.single(id) : rowAt(this.families, group);
    }

    // The first member of the name if the two cannot stand together.
    private join(
        this: mut<Members>,
        syntax: Syntax,
        first: uint32,
        id: DeclarationId,
        store: mut<Families>,
    ): DeclarationId | null {
        const prior = new Id<Declaration>(first);
        if (!overloadable(syntax, first) || !overloadable(syntax, id.position)) {
            return prior;
        }
        const next = rowCount(this.families);
        const known = this.groups.insert(first, 0, next);
        if (known === null) {
            const pair = store.extend(Family.single(prior), id);
            appendRow(this.families, pair);
            this.groups.insert(id.position, 0, next);
            this.show(syntax, next, prior, store);
        } else {
            const longer = store.extend(rowAt(this.families, known), id);
            replaceRow(this.families, known, longer);
            this.groups.insert(id.position, 0, known);
        }
        this.show(syntax, known ?? next, id, store);
        return null;
    }

    // Adds a member of the group to those that every user of the class sees.
    private show(this: mut<Members>, syntax: Syntax, group: uint32, id: DeclarationId, store: mut<Families>): void {
        if (restricted(syntax, id)) {
            return;
        }
        const next = rowCount(this.families);
        const known = this.open.insert(group, 0, next);
        if (known === null) {
            appendRow(this.families, Family.single(id));
        } else {
            const longer = store.extend(rowAt(this.families, known), id);
            replaceRow(this.families, known, longer);
        }
    }

    declare(
        this: mut<Members>,
        syntax: Syntax,
        id: DeclarationId,
        row: Declaration,
        store: mut<Families>,
    ): DeclarationId | null {
        this.counts.append(0);
        const owner = row.parent;
        if (owner === null) {
            return null;
        }
        const data = syntax.production(row.definition);
        if (is<Field>(data)) {
            const slot = this.counts.at(owner.position);
            this.fields.insert(owner.position, slot, id.position);
            this.slots.insert(owner.position, id.position, slot);
            this.counts.replace(owner.position, slot + 1);
        }
        if (is<Constructor>(data)) {
            const prior = this.constructors.insert(owner.position, 0, id.position);
            return prior === null ? null : this.join(syntax, prior, id, store);
        }
        if (is<Routine>(data) && is<OperatorKey>(syntax.production(data.name.of(row.definition)))) {
            return null;
        }
        const key = nameId(syntax, row.name);
        if (beside(data)) {
            const prior = this.statics.insert(owner.position, key.position, id.position);
            return prior === null ? null : this.join(syntax, prior, id, store);
        }
        const prior = this.instances.insert(owner.position, key.position, id.position);
        return prior === null ? null : this.join(syntax, prior, id, store);
    }

    fieldCount(owner: DeclarationId): uint32 {
        return this.counts.at(owner.position);
    }

    field(owner: DeclarationId, slot: uint32): DeclarationId {
        if (slot >= this.fieldCount(owner)) {
            invalidRange("Invalid field position");
        }
        const position = this.fields.lookup(owner.position, slot);
        if (position === null) {
            throw new Error("Missing field");
        }
        return new Id<Declaration>(position);
    }

    position(owner: DeclarationId, field: DeclarationId): uint32 {
        const slot = this.slots.lookup(owner.position, field.position);
        if (slot === null) {
            throw new Error("Field outside receiver class");
        }
        return slot;
    }

    initializer(owner: DeclarationId): DeclarationId | null {
        const member = this.constructors.lookup(owner.position, 0);
        return member === null ? null : new Id<Declaration>(member);
    }

    // The public members that share the name of this one. Null if all are private.
    openFamily(syntax: Syntax, id: DeclarationId): Family | null {
        const group = this.groups.lookup(id.position, 0);
        if (group === null) {
            return restricted(syntax, id) ? null : Family.single(id);
        }
        const open = this.open.lookup(group, 0);
        return open === null ? null : rowAt(this.families, open);
    }

    lookup(syntax: Syntax, owner: DeclarationId, site: NodeId, shared: boolean): DeclarationId | null {
        const file = syntax.fileOf(syntax.definition(owner.position));
        return this.found(
            owner,
            syntax.fileOf(site).position === file.position
                ? nameId(syntax, site)
                : file.findName(spelling(syntax, site)),
            shared,
        );
    }

    // The static function or the constant with the name.
    shared(syntax: Syntax, owner: DeclarationId, label: string): DeclarationId | null {
        return this.found(owner, syntax.fileOf(syntax.definition(owner.position)).findName(label), true);
    }

    private found(owner: DeclarationId, name: NameId | null, shared: boolean): DeclarationId | null {
        if (name === null) {
            return null;
        }
        const member = shared
            ? this.statics.lookup(owner.position, name.position)
            : this.instances.lookup(owner.position, name.position);
        return member === null ? null : new Id<Declaration>(member);
    }
}

export class Declarations {
    rows: Arena<Declaration>;
    members: Members;
    heads: Heads;

    constructor(syntax: Syntax, core: owned<CoreCatalog>) {
        this.rows = new Arena<Declaration>();
        this.members = new Members();
        this.heads = new Heads(syntax, move(core));
    }

    private insert(this: mut<Declarations>, syntax: Syntax, position: uint32): DeclarationId | null {
        const definition = syntax.definition(position);
        const name = definitionName(syntax, definition);
        const parent = syntax.containingDeclaration(position);
        const owner = parent === null ? null : new Id<Declaration>(parent);
        const row = new Declaration(definition, name, owner, syntax.definitionEnd(position));
        const id = this.rows.add(row);
        const conflict = this.members.declare(syntax, id, row, this.heads.families);
        if (owner !== null) {
            return conflict;
        }
        const data = syntax.production(definition);
        // The names of a pattern are declarations of their own.
        if (hasParts(syntax, name)) {
            return null;
        }
        // An alias for an omitted input has a declaration for its type, but no name in the module.
        if (
            is<TypeAlias>(data) &&
            syntax.items.placed(definition.position) === null &&
            syntax.fileOf(definition).parsed.unit().described()
        ) {
            return null;
        }
        const key = nameId(syntax, name);
        if (is<Contract>(data) || is<TypeAlias>(data)) {
            const type = new DeclaredType(id, definition);
            const prior = this.heads.declareNamedType(key, type);
            if (prior !== null) {
                return prior.owner;
            }
            if (!is<Contract>(data) || data.role.same(contractInterface)) {
                return null;
            }
        }
        return this.heads.declare(syntax, key, id);
    }

    // The definitions of a text of `code`. No name leads there.
    append(this: mut<Declarations>, syntax: Syntax): void {
        this.heads.extend(syntax.nameCount());
        for (let position = this.rows.count(); position < syntax.definitionCount(); position += 1) {
            const definition = syntax.definition(position);
            const row = new Declaration(
                definition,
                definitionName(syntax, definition),
                null,
                syntax.definitionEnd(position),
            );
            const id = this.rows.add(row);
            this.members.declare(syntax, id, row, this.heads.families);
        }
    }

    // Takes the declarations of the source of the language away. No key of an index can lead there afterwards.
    withdraw(this: mut<Declarations>, count: uint32): void {
        while (this.rows.count() > count) {
            this.rows.pop();
        }
    }

    collect(this: mut<Declarations>, syntax: Syntax, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < syntax.definitionCount(); position += 1) {
            const prior = this.insert(syntax, position);
            if (prior === null) {
                continue;
            }
            const name = this.rows.at(new Id<Declaration>(position)).name;
            const first = this.rows.at(prior).name;
            if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) {
                return false;
            }
        }
        this.heads.close(syntax);
        return true;
    }
}
