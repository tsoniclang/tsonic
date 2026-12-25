import { Id } from "../../base/identity/id.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { ModuleConstant, Parameter } from "../../syntax/nodes/declaration.js";
import { arrowParameterRole, catchParameterRole, loopItemRole } from "../../syntax/tokens/declaration-roles.js";
import type { Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import { Part, Parts, RestPart } from "../../syntax/nodes/parts.js";
import { patternNames } from "../../syntax/grammar/pattern-names.js";
import { Local, Uninitialized } from "../../syntax/nodes/statement.js";
import type { Syntax } from "../../syntax/tree/tree.js";

export function hasParts(syntax: Syntax, name: NodeId): boolean { return is<Parts>(syntax.production(name)); }

export function partNames(syntax: Syntax, root: NodeId, names: mut<NodeList>): void {
    const file = syntax.fileOf(root);
    const found = patternNames(file.parsed, root.position - file.start);
    for (let index: uint32 = 0; index < found.count(); index += 1) names.append(new Id<Node>(file.start + found.at(index)));
}

function declared(syntax: Syntax, item: NodeId, name: NodeId, single: boolean, names: mut<NodeList>): void {
    if (hasParts(syntax, name)) partNames(syntax, name, names);
    else if (single) names.append(item);
}

// The names that this node declares in its block. The first child of each is the name itself. The table of the inputs has the
// single names of a function.
export function declaredNames(syntax: Syntax, item: NodeId, names: mut<NodeList>): void {
    const data = syntax.production(item);
    if (is<Uninitialized>(data)) {
        names.append(item);
        return;
    }
    // Directly in a pattern of a module.
    if (is<Part>(data) || is<RestPart>(data)) partNames(syntax, item, names);
    if (is<Local>(data)) declared(syntax, item, data.name.of(item), true, names);
    if (!is<Parameter>(data)) return;
    const role = data.role;
    const single = role.same(arrowParameterRole) || role.same(catchParameterRole) || role.same(loopItemRole);
    declared(syntax, item, data.name.of(item), single, names);
}

// Whether a node of a constant of a module is a part of what is evaluated: its value, or a default in its pattern.
export function evaluated(syntax: Syntax, constant: NodeId, data: ModuleConstant, position: uint32): boolean {
    const name = data.name.of(constant);
    return position >= data.value.of(constant).position || (hasParts(syntax, name) && position < syntax.subtreeEnd(name));
}

// Where that begins.
export function evaluation(syntax: Syntax, constant: NodeId, data: ModuleConstant): NodeId {
    const name = data.name.of(constant);
    return hasParts(syntax, name) ? name : data.value.of(constant);
}
