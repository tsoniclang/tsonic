import { Id } from "../base/id.js";
import { is, type mut } from "../platform/core.js";
import { Identifier } from "../syntax/production.js";
import { Parameter } from "../syntax/declaration.js";
import { arrowParameterRole, catchParameterRole, loopItemRole } from "../syntax/declaration-roles.js";
import type { Node, NodeId, NodeList } from "../syntax/node.js";
import { GapPart, Part, PartName, Parts, RestPart } from "../syntax/parts.js";
import { Local, Uninitialized } from "../syntax/statement.js";
import type { Syntax } from "../syntax/tree.js";

export function hasParts(syntax: Syntax, name: NodeId): boolean { return is<Parts>(syntax.production(name)); }

// The new names of the parts, in the order of the source. A default can have names of its own, which stay inside of it.
function partNames(syntax: Syntax, root: NodeId, names: mut<NodeList>): void {
    const end = syntax.subtreeEnd(root);
    let position = root.position;
    while (position < end) {
        const node = new Id<Node>(position);
        const data = syntax.production(node);
        if (is<PartName>(data)) names.append(node);
        const part = is<Parts>(data) || is<Part>(data) || is<RestPart>(data) || is<GapPart>(data) || is<PartName>(data)
            || is<Identifier>(data);
        position = part ? position + 1 : syntax.subtreeEnd(node);
    }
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
    if (is<Local>(data)) declared(syntax, item, data.name.of(item), true, names);
    if (!is<Parameter>(data)) return;
    const role = data.role;
    const single = role.same(arrowParameterRole) || role.same(catchParameterRole) || role.same(loopItemRole);
    declared(syntax, item, data.name.of(item), single, names);
}
