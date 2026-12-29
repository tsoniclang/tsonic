import { Id } from "../../base/identity/id.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { ModuleConstant, Parameter } from "../../syntax/nodes/declaration.js";
import { arrowParameterRole, catchParameterRole, loopItemRole } from "../../syntax/tokens/declaration-roles.js";
import type { Child } from "../../syntax/nodes/children.js";
import type { Production } from "../../syntax/nodes/production.js";
import type { Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import { Part, Parts, RestPart } from "../../syntax/nodes/parts.js";
import { patternNames } from "../../syntax/grammar/pattern-names.js";
import { Local, Uninitialized } from "../../syntax/nodes/statement.js";
import type { Syntax } from "../../syntax/tree/tree.js";

export function hasParts(syntax: Syntax, name: NodeId): boolean {
    return is<Parts>(syntax.production(name));
}

export function partNames(syntax: Syntax, root: NodeId, names: mut<NodeList>): void {
    const file = syntax.fileOf(root);
    const found = patternNames(file.parsed, root.position - file.start);
    for (let index: uint32 = 0; index < found.count(); index += 1) {
        names.append(new Id<Node>(file.start + found.at(index)));
    }
}

// Before and after file placement a local or parameter binds its name in its parent region.
export function localName(data: Production): Child | null {
    if (is<Local>(data)) {
        return data.name;
    }
    if (is<Uninitialized>(data)) {
        return data.name;
    }
    return is<Parameter>(data) ? data.name : null;
}

// The names that this node declares in its block. The first child of each is the name itself. The table of the inputs has the
// single names of a function.
export function declaredNames(syntax: Syntax, item: NodeId, names: mut<NodeList>): void {
    const data = syntax.production(item);
    // Directly in a pattern of a module.
    if (is<Part>(data) || is<RestPart>(data)) {
        partNames(syntax, item, names);
    }
    const child = localName(data);
    if (child === null) {
        return;
    }
    const name = child.of(item);
    if (hasParts(syntax, name)) {
        partNames(syntax, name, names);
        return;
    }
    if (is<Parameter>(data)) {
        const role = data.role;
        if (!role.same(arrowParameterRole) && !role.same(catchParameterRole) && !role.same(loopItemRole)) {
            return;
        }
    }
    names.append(item);
}

// Whether a node of a constant of a module is a part of what is evaluated: its value, or a default in its pattern.
export function evaluated(syntax: Syntax, constant: NodeId, data: ModuleConstant, position: uint32): boolean {
    const name = data.name.of(constant);
    return (
        position >= data.value.of(constant).position || (hasParts(syntax, name) && position < syntax.subtreeEnd(name))
    );
}

// Where that begins.
export function evaluation(syntax: Syntax, constant: NodeId, data: ModuleConstant): NodeId {
    const name = data.name.of(constant);
    return hasParts(syntax, name) ? name : data.value.of(constant);
}
