import { Id } from "../../base/identity/id.js";
import { Table } from "../../base/identity/table.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { Contract, ModuleConstant, Routine } from "../../syntax/nodes/declaration.js";
import type { NameId, NodeId } from "../../syntax/nodes/node.js";
import { PartName } from "../../syntax/nodes/parts.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { CoreCatalog, CoreDeclaration, taskAlias, typeRole, valueRole } from "../declarations/core.js";
import { type DeclarationId, definitionName, exported, spelling } from "../declarations/declaration.js";
import { ClassValue, ConstantValue, DeclaredType, Families, Family, firstSource, Targets,
    type SourceValue, type TypeTarget, type ValueBinding } from "../declarations/symbol.js";

// Project name ids already distinguish identical spellings in different modules.
export class Heads {
    readonly core: CoreCatalog;
    families: Families;
    // `Indexed`, if the project has the source of the language.
    indexed: DeclaredType | null;
    // `FunctionAst`, if the project has the source of the language.
    arrow: DeclaredType | null;
    private types: Table<string, DeclaredType | null>;
    private values: Table<string, SourceValue | null>;
    private published: Table<string, SourceValue | null>;

    constructor(syntax: Syntax) {
        this.core = new CoreCatalog();
        this.families = new Families();
        this.indexed = null;
        this.arrow = null;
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

    namedType(name: NameId): DeclaredType | null { return this.types.at(name); }

    declareNamedType(this: mut<Heads>, name: NameId, binding: DeclaredType): DeclaredType | null {
        const prior = this.types.at(name);
        if (prior !== null) return prior;
        this.types.exchange(name, binding);
        return null;
    }

    // The language's own meaning of a name. Its source has what the compiler does not have by itself.
    language(syntax: Syntax, name: string): Targets | null {
        const binding = this.core.lookup(name);
        const type = binding === null ? null : typeRole(binding);
        const value = binding === null ? null : valueRole(binding);
        const file = syntax.language();
        const key = file === null ? null : syntax.file(file).findName(name);
        if (key === null) return binding === null ? null : new Targets(type, value);
        const written = this.direct(syntax, key, true);
        if (binding === null && written.type === null && written.value === null) return null;
        return new Targets(type ?? written.type, value ?? written.value);
    }

    // The names that `language` knows, each once.
    languageNames(syntax: Syntax): List<string> {
        let names = createList<string>();
        for (let word: uint32 = 0; word < this.core.count(); word += 1) appendRow(names, this.core.at(word).name);
        appendRow(names, taskAlias);
        const file = syntax.language();
        const first = file === null ? syntax.definitionCount() : syntax.firstDefinition(file);
        for (let index = first; index < syntax.definitionCount(); index += 1) {
            const node = syntax.definition(index);
            if (syntax.containingDeclaration(index) !== null || !exported(syntax, node)) continue;
            const name = spelling(syntax, definitionName(syntax, node));
            // Several functions with one name stand together.
            if (this.core.lookup(name) === null && rowAt(names, rowCount(names) - 1) !== name) appendRow(names, name);
        }
        return move(names);
    }

    // Whether a name leads to a declaration in the source of the language.
    ofLanguage(syntax: Syntax, type: TypeTarget | null, value: ValueBinding | null): boolean {
        const file = syntax.language();
        if (file === null) return false;
        // What such a parameter reads is a class of that source.
        if (is<CoreDeclaration>(type)) return type.isQuotedAccess();
        const owner = is<DeclaredType>(type) ? type.owner : firstSource(value);
        return owner !== null && owner.position >= syntax.firstDefinition(file) && owner.position < syntax.firstDefinition(file + 1);
    }

    declare(this: mut<Heads>, syntax: Syntax, name: NameId, id: DeclarationId): DeclarationId | null {
        const data = syntax.production(syntax.definition(id.position));
        const prior = this.values.at(name);
        if (prior !== null) {
            if (!is<Family>(prior) || !is<Routine>(data)) return firstSource(prior);
            const extended = this.families.extend(prior, id);
            this.values.exchange(name, extended);
        } else if (is<Contract>(data)) this.values.exchange(name, new ClassValue(id));
        else if (is<ModuleConstant>(data) || is<PartName>(data)) this.values.exchange(name, new ConstantValue(id));
        else this.values.exchange(name, Family.single(id));
        return null;
    }

    private visible(this: mut<Heads>, syntax: Syntax, value: SourceValue): SourceValue | null {
        if (is<ClassValue>(value)) return exported(syntax, syntax.definition(value.owner.position)) ? value : null;
        if (is<ConstantValue>(value)) return exported(syntax, syntax.definition(value.owner.position)) ? value : null;
        let count: uint32 = 0;
        for (let slot: uint32 = 0; slot < value.count(); slot += 1) {
            const id = this.families.at(value, slot);
            if (exported(syntax, syntax.definition(id.position))) count += 1;
        }
        if (count === 0) return null;
        if (count === value.count()) return value;
        let subset: Family | null = null;
        for (let slot: uint32 = 0; slot < value.count(); slot += 1) {
            const id = this.families.at(value, slot);
            if (!exported(syntax, syntax.definition(id.position))) continue;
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
        if (type !== null) return type.site;
        const first = firstSource(this.value(name, false));
        return first === null ? null : syntax.definition(first.position);
    }
}
