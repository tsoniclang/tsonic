import { ComputedFunction, Constructor, Contract, Field, ModuleConstant, OperatorKey, Routine, TypeAlias } from "../syntax/declaration.js";
import { routineStaticMethod } from "../syntax/declaration-roles.js";
import { PartName } from "../syntax/parts.js";
import { Identifier, type Production } from "../syntax/production.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Error, is, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { findUnits, sliceUnits, unitLength } from "../platform/strings.js";
import type { NameId, NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";

export class Declaration implements ImplicitlyCopyable {
    readonly definition: NodeId;
    readonly name: NodeId;
    readonly parent: Id<Declaration> | null;
    readonly end: uint32;

    constructor(definition: NodeId, name: NodeId, parent: Id<Declaration> | null, end: uint32) {
        this.definition = definition;
        this.name = name;
        this.parent = parent;
        this.end = end;
    }
}

export type DeclarationId = Id<Declaration>;
export type DeclarationList = IdList<Declaration>;

export function nameId(syntax: Syntax, node: NodeId): NameId {
    const data = syntax.production(node);
    if (!is<Identifier>(data)) throw new Error("Expected name");
    return syntax.nameId(node, data);
}

export function spelling(syntax: Syntax, node: NodeId): string {
    const data = syntax.production(node);
    if (!is<Identifier>(data)) throw new Error("Expected name");
    return syntax.spelling(node, data);
}

// How a message names a declaration: as its library does, if it is one of a library.
export function libraryName(syntax: Syntax, definition: NodeId, name: NodeId): string {
    const item = syntax.items.placed(definition.position);
    return item === null ? spelling(syntax, name) : syntax.items.at(item).native;
}

export function definitionName(syntax: Syntax, node: NodeId): NodeId {
    const data = syntax.production(node);
    if (is<Contract>(data)) return data.header.name.of(node);
    if (is<TypeAlias>(data)) return data.name.of(node);
    if (is<ModuleConstant>(data)) return data.name.of(node);
    if (is<PartName>(data)) return data.name.of(node);
    if (is<Field>(data)) return data.name.of(node);
    if (is<Constructor>(data)) return data.name.of(node);
    // The arrow of a text has no name. The whole stands for it.
    if (is<ComputedFunction>(data)) return node;
    if (!is<Routine>(data)) throw new Error("Expected declaration");
    const name = data.name.of(node);
    const key = syntax.production(name);
    return is<OperatorKey>(key) ? key.name.of(name) : name;
}

// Whether a member belongs to the class and not to its objects: a static function or a constant.
export function beside(data: Production): boolean {
    return is<ModuleConstant>(data) || (is<Routine>(data) && data.modifiers.role.same(routineStaticMethod));
}

export function exported(syntax: Syntax, node: NodeId): boolean {
    const whole = syntax.patternOf(node);
    const data = syntax.production(whole === null ? node : syntax.definition(whole));
    if (is<Routine>(data)) return data.modifiers.exported;
    if (is<ModuleConstant>(data)) return data.exported;
    if (is<Contract>(data)) return data.exported;
    if (is<TypeAlias>(data)) return data.exported;
    return false;
}

// `n.File` in the place of a type or after `new` is one name with a point in it.
export class PointedName implements ImplicitlyCopyable {
    readonly space: string;
    readonly name: string;

    constructor(space: string, name: string) {
        this.space = space;
        this.name = name;
    }
}

export function pointed(label: string): PointedName | null {
    const point: uint32 | null = findUnits(label, ".", 0);
    if (point === null) return null;
    const space = sliceUnits(label, 0, point);
    const name = sliceUnits(label, point + 1, unitLength(label));
    return space === null || name === null ? null : new PointedName(space, name);
}
