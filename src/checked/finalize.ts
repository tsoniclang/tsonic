import type { Bindings } from "../binding/scopes.js";
import type { Bodies } from "../check/operations.js";
import type { ContextId, DeclarationId, NodeId } from "../model/ids.js";
import type { uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { ProgramData } from "./data.js";
import { CheckedProgram } from "./program.js";

function checkAnnotation(syntax: Syntax, bodies: Bodies, root: NodeId, context: ContextId, slot: uint32 | null): void {
    let type = root;
    while (true) {
        if (bodies.useAt(type, context) !== "Annotation" || bodies.parameterAt(type) !== slot) {
            throw new Error("Missing annotation use");
        }
        if (syntax.kind(type) !== "GroupedType") return;
        type = syntax.child(type, 0);
    }
}

export function finish(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    selected: DeclarationId): CheckedProgram {
    const module = syntax.root();
    if (!syntax.complete() || syntax.unit().id().index() !== bindings.module().index()
        || syntax.childCount(module) !== bindings.count() || headers.count() !== bindings.count()
        || bodies.count() !== bindings.count() || bodies.contextFor(module) !== null) {
        throw new Error("Unclosed module");
    }
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const declaration = bindings.declarationAt(position);
        const definition = syntax.child(module, position);
        const name = syntax.child(definition, 0);
        const annotation = syntax.result(definition);
        const block = syntax.body(definition);
        const scope = bindings.blockScope(declaration);
        const id = bodies.entryFor(declaration);
        const context = bodies.contextFor(definition);
        if (id === null || context === null || id.index() !== position || context.index() !== id.index()) {
            throw new Error("Missing entry or context");
        }
        const body = bodies.entry(id);
        if (bindings.functionNode(declaration).index() !== definition.index()
            || bindings.nameNode(declaration).index() !== name.index()
            || bindings.blockNode(scope).index() !== block.index()
            || headers.annotation(declaration).index() !== annotation.index()
            || body.declaration().index() !== declaration.index()
            || body.functionNode().index() !== definition.index()
            || body.scope().index() !== scope.index() || body.body().index() !== block.index()
            || body.callableType().index() !== headers.callableType(declaration).index()
            || headers.types().parameterCount(body.callableType()) !== syntax.parameterCount(definition)
            || body.resultType().index() !== headers.resultType(declaration).index()
            || bodies.useAt(definition, context) !== "Function"
            || bodies.useAt(name, context) !== "DefiningName"
            || bodies.useAt(block, context) !== "Block"
            || bodies.exitOf(scope, context)?.exit() !== "Normal") {
            throw new Error("Inconsistent checked entry");
        }
        for (let slot: uint32 = 0; slot < syntax.parameterCount(definition); slot += 1) {
            const parameter = syntax.parameter(definition, slot);
            const binding = syntax.child(parameter, 0);
            if (bindings.parameterPosition(scope, syntax.nameId(binding)) !== slot
                || bodies.useAt(parameter, context) !== "Parameter" || bodies.parameterAt(parameter) !== slot
                || bodies.useAt(binding, context) !== "ParameterName" || bodies.parameterAt(binding) !== slot) {
                throw new Error("Inconsistent parameter binding");
            }
            checkAnnotation(syntax, bodies, syntax.child(parameter, 1), context, slot);
        }
        checkAnnotation(syntax, bodies, annotation, context, null);
    }
    const root = bodies.entryFor(selected);
    if (root === null) throw new Error("No published application entry");
    return new CheckedProgram(new ProgramData(syntax, bindings, headers, bodies, root));
}
