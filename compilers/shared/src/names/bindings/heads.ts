import { PairIndex } from "../../base/identity/pair-index.js";
import { issueKIND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { ConditionalType, Entry, Inferred, TypeApplication, TypeSequence } from "../../syntax/nodes/type-syntax.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { sequenceEntries } from "../../syntax/tokens/declaration-roles.js";
import { Id } from "../../base/identity/id.js";
import { Table } from "../../base/identity/table.js";
import { type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { Contract, ModuleConstant, Routine } from "../../syntax/nodes/declaration.js";
import type { NameId, NodeId } from "../../syntax/nodes/node.js";
import { PartName } from "../../syntax/nodes/parts.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type CoreCatalog, typeRole, valueRole } from "../declarations/core.js";
import { type DeclarationId, exported, nameId } from "../declarations/declaration.js";
import {
    ClassValue,
    ConstantValue,
    DeclaredType,
    Families,
    Family,
    firstSource,
    Targets,
    TypeBinder,
    type SourceValue,
} from "../declarations/symbol.js";

// Project name ids already distinguish identical spellings in different modules.
export class Heads {
    readonly core: CoreCatalog;
    families: Families;
    private types: Table<string, DeclaredType | null>;
    private values: Table<string, SourceValue | null>;
    private published: Table<string, SourceValue | null>;

    constructor(syntax: Syntax, core: owned<CoreCatalog>) {
        this.core = move(core);
        this.families = new Families();
        this.types = new Table<string, DeclaredType | null>();
        this.values = new Table<string, SourceValue | null>();
        this.published = new Table<string, SourceValue | null>();
        for (let position: uint32 = 0; position < syntax.nameCount(); position += 1) {
            this.types.append(null);
            this.values.append(null);
        }
    }

    // The words that only the texts of `code` have. Nothing is declared with them.
    extend(this: mut<Heads>, count: uint32): void {
        while (this.types.count() < count) {
            this.types.append(null);
            this.values.append(null);
            this.published.append(null);
        }
    }

    namedType(name: NameId): DeclaredType | null {
        return this.types.at(name);
    }

    declareNamedType(this: mut<Heads>, name: NameId, binding: DeclaredType): DeclaredType | null {
        const prior = this.types.at(name);
        if (prior !== null) {
            return prior;
        }
        this.types.exchange(name, binding);
        return null;
    }

    // Links carry the catalog identity. The ast signatures belong to a graph
    // request and can disappear if the program only passes the name on.
    language(name: string): Targets | null {
        const binding = this.core.lookup(name);
        return binding === null ? null : new Targets(typeRole(binding), valueRole(binding));
    }

    declare(this: mut<Heads>, syntax: Syntax, name: NameId, id: DeclarationId): DeclarationId | null {
        const data = syntax.production(syntax.definition(id.position));
        const prior = this.values.at(name);
        if (prior !== null) {
            if (!is<Family>(prior) || !is<Routine>(data)) {
                return firstSource(prior);
            }
            const extended = this.families.extend(prior, id);
            this.values.exchange(name, extended);
        } else if (is<Contract>(data)) {
            this.values.exchange(name, new ClassValue(id));
        } else if (is<ModuleConstant>(data) || is<PartName>(data)) {
            this.values.exchange(name, new ConstantValue(id));
        } else {
            this.values.exchange(name, Family.single(id));
        }
        return null;
    }

    private visible(this: mut<Heads>, syntax: Syntax, value: SourceValue): SourceValue | null {
        if (is<ClassValue>(value)) {
            return exported(syntax, syntax.definition(value.owner.position)) ? value : null;
        }
        if (is<ConstantValue>(value)) {
            return exported(syntax, syntax.definition(value.owner.position)) ? value : null;
        }
        let count: uint32 = 0;
        for (let slot: uint32 = 0; slot < value.count(); slot += 1) {
            const id = this.families.at(value, slot);
            if (exported(syntax, syntax.definition(id.position))) {
                count += 1;
            }
        }
        if (count === 0) {
            return null;
        }
        if (count === value.count()) {
            return value;
        }
        let subset: Family | null = null;
        for (let slot: uint32 = 0; slot < value.count(); slot += 1) {
            const id = this.families.at(value, slot);
            if (!exported(syntax, syntax.definition(id.position))) {
                continue;
            }
            subset = subset === null ? Family.single(id) : this.families.extend(subset, id);
        }
        return subset;
    }

    close(this: mut<Heads>, syntax: Syntax): void {
        for (let row: uint32 = 0; row < this.values.count(); row += 1) {
            const value: SourceValue | null = this.values.at(new Id<string>(row));
            const visible = value === null ? null : this.visible(syntax, value);
            this.published.append(visible);
        }
    }

    value(name: NameId, external: boolean): SourceValue | null {
        return external ? this.published.at(name) : this.values.at(name);
    }

    direct(syntax: Syntax, name: NameId, external: boolean): Targets {
        const type = this.namedType(name);
        const hidden = external && type !== null && !exported(syntax, type.site);
        return new Targets(hidden ? null : type, this.value(name, external));
    }

    definition(syntax: Syntax, name: NameId): NodeId | null {
        const type = this.namedType(name);
        if (type !== null) {
            return type.site;
        }
        const first = firstSource(this.value(name, false));
        return first === null ? null : syntax.definition(first.position);
    }
}

class Scope implements ImplicitlyCopyable {
    readonly root: uint32;
    readonly end: uint32;
    readonly condition: uint32 | null;

    constructor(root: uint32, end: uint32, condition: uint32 | null) {
        this.root = root;
        this.end = end;
        this.condition = condition;
    }
}

class LocalType implements ImplicitlyCopyable {
    readonly declaration: NodeId;
    readonly ordinal: uint32;
    readonly start: uint32;

    constructor(declaration: NodeId, ordinal: uint32, start: uint32) {
        this.declaration = declaration;
        this.ordinal = ordinal;
        this.start = start;
    }
}

// Preorder intervals let a nested domain hide an outer name without changing the outer table.
// The same capture in two positions has one declaration and therefore one substitution key.
export class TypeScopes {
    private stack: List<Scope>;
    private rows: List<LocalType>;
    private names: PairIndex;
    private declared: PairIndex;
    private holes: PairIndex;

    constructor() {
        this.stack = createList<Scope>();
        this.rows = createList<LocalType>();
        this.names = new PairIndex();
        this.declared = new PairIndex();
        this.holes = new PairIndex();
    }

    private domain(this: mut<TypeScopes>, syntax: Syntax, site: NodeId, list: NodeId, reports: mut<Reports>): boolean {
        appendRow(this.stack, new Scope(site.position, syntax.subtreeEnd(site), null));
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const term = syntax.child(list, slot);
            const data = syntax.production(term);
            if (!is<Entry>(data)) {
                continue;
            }
            const domain = data.domain.of(term);
            const head = syntax.production(domain);
            if (is<Identifier>(head) && syntax.spelling(domain, head) === "_") {
                this.holes.insert(domain.position, 0, 0);
            }
            const label = data.label;
            if (label === null) {
                continue;
            }
            const name = label.of(term);
            const key = nameId(syntax, name);
            this.declared.insert(key.position, 0, 0);
            const previous = this.names.insert(site.position, key.position, rowCount(this.rows));
            if (previous === null) {
                appendRow(this.rows, new LocalType(term, slot, syntax.subtreeEnd(term)));
            } else {
                const earlier = rowAt(this.rows, previous).declaration;
                if (
                    !reports.report(
                        Finding.plain(issueKIND01, syntax.span(name), syntax.span(syntax.child(earlier, 0))),
                    )
                ) {
                    return false;
                }
            }
        }
        return true;
    }

    private capture(this: mut<TypeScopes>, syntax: Syntax, site: NodeId, name: NodeId): void {
        for (let index = rowCount(this.stack); index > 0; index -= 1) {
            const frame = rowAt(this.stack, index - 1);
            if (frame.condition === null || site.position < frame.condition) {
                continue;
            }
            const key = nameId(syntax, name);
            this.declared.insert(key.position, 0, 0);
            const next = rowCount(this.rows);
            if (this.names.insert(frame.root, key.position, next) === null) {
                appendRow(this.rows, new LocalType(site, next, site.position));
            }
            return;
        }
    }

    enter(this: mut<TypeScopes>, syntax: Syntax, site: NodeId, reports: mut<Reports>): boolean {
        while (rowCount(this.stack) !== 0 && rowAt(this.stack, rowCount(this.stack) - 1).end <= site.position) {
            popRow(this.stack);
        }
        const data = syntax.production(site);
        if (is<ConditionalType>(data)) {
            appendRow(
                this.stack,
                new Scope(site.position, data.no.of(site).position, data.condition.of(site).position),
            );
        } else if (is<Inferred>(data)) {
            this.capture(syntax, site, data.name.of(site));
        } else if (is<TypeApplication>(data) && data.inputs.count !== 0) {
            for (let slot: uint32 = 0; slot < data.inputs.count; slot += 1) {
                const term = syntax.child(site, data.inputs.first + slot);
                const input = syntax.production(term);
                if (slot === 0 && is<TypeSequence>(input) && input.role.same(sequenceEntries)) {
                    return this.domain(syntax, site, term, reports);
                }
                if (is<Identifier>(input) && syntax.spelling(term, input) === "_") {
                    this.holes.insert(term.position, 0, 0);
                }
            }
        }
        return true;
    }

    binding(owner: DeclarationId, name: NameId, site: NodeId): TypeBinder | null {
        for (let index = rowCount(this.stack); index > 0; index -= 1) {
            const frame = rowAt(this.stack, index - 1);
            const slot = this.names.lookup(frame.root, name.position);
            if (slot !== null) {
                const local = rowAt(this.rows, slot);
                if (local.start <= site.position) {
                    return new TypeBinder(new DeclaredType(owner, local.declaration), local.ordinal);
                }
            }
        }
        return null;
    }

    known(name: NameId): boolean {
        return this.declared.lookup(name.position, 0) !== null;
    }

    hole(site: NodeId): boolean {
        return this.holes.lookup(site.position, 0) !== null;
    }
}
