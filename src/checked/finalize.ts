import type { Bindings } from "../binding/scopes.js";
import type { Bodies } from "../check/operations.js";
import { type ContextId, type DeclarationId, NodeId, type TypeId } from "../model/ids.js";
import type { uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { ProgramData } from "./data.js";
import { CheckedProgram } from "./program.js";

function checkAnnotation(headers: Headers, bodies: Bodies, root: NodeId, end: uint32, context: ContextId,
    slot: uint32 | null, type: TypeId): void {
    if (headers.typeAt(root)?.index() !== type.index()) throw new Error("Wrong annotation type");
    for (let position = root.index(); position < end; position += 1) {
        const site = new NodeId(position);
        const role = bodies.useAt(site, context);
        if ((role !== "Annotation" && role !== "TypeName" && role !== "SignatureName" && role !== "SignatureInput")
            || bodies.parameterAt(site) !== slot || headers.typeAt(site) === null) {
            throw new Error("Missing annotation use");
        }
    }
}

export function finish(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    selected: DeclarationId): CheckedProgram {
    const module = syntax.root();
    if (!syntax.complete() || syntax.unit().id().index() !== bindings.module().index()
        || syntax.childCount(module) !== bindings.count() || headers.count() !== bindings.count()
        || bodies.count() + 1 !== bindings.scopeCount() || bodies.contextCount() !== bindings.count()
        || bodies.contextFor(module) !== null) {
        throw new Error("Unclosed module");
    }
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const declaration = bindings.declarationAt(position);
        const definition = syntax.child(module, position);
        const name = syntax.child(definition, 0);
        const id = bodies.entryFor(declaration);
        const context = bodies.contextFor(definition);
        if (context === null || bodies.context(context).declaration.index() !== position
            || bindings.definition(declaration).index() !== definition.index()
            || bindings.nameNode(declaration).index() !== name.index()
            || bodies.useAt(name, context) !== "DefiningName") {
            throw new Error("Inconsistent checked declaration");
        }
        if (syntax.kind(definition) === "TypeAlias") {
            if (id !== null || bodies.useAt(definition, context) !== "TypeAlias") throw new Error("Invalid alias context");
            checkAnnotation(headers, bodies, syntax.child(definition, 1), bindings.extent(declaration, syntax),
                context, null, headers.declaredType(declaration));
            continue;
        }
        const annotation = syntax.result(definition);
        const block = syntax.body(definition);
        const scope = bindings.blockScope(declaration);
        if (id === null || bodies.contextOf(id).index() !== context.index()) throw new Error("Missing entry or context");
        const body = bodies.entry(id);
        if (bindings.blockNode(scope).index() !== block.index()
            || headers.annotation(declaration).index() !== annotation.index()
            || body.declaration().index() !== declaration.index()
            || body.functionNode().index() !== definition.index()
            || body.scope().index() !== scope.index() || body.body().index() !== block.index()
            || body.callableType().index() !== headers.callableType(declaration).index()
            || headers.types().parameterCount(body.callableType()) !== syntax.parameterCount(definition)
            || body.resultType().index() !== headers.resultType(declaration).index()
            || bodies.useAt(definition, context) !== "Function"
            || bodies.useAt(block, context) !== "Block"
            || bodies.exitOf(scope, context)?.exit() !== "Normal") {
            throw new Error("Inconsistent checked entry");
        }
        for (let slot: uint32 = 0; slot < syntax.parameterCount(definition); slot += 1) {
            const parameter = syntax.parameter(definition, slot);
            const binding = syntax.child(parameter, 0);
            const type = headers.types().parameterType(body.callableType(), slot);
            if (headers.typeAt(binding)?.index() !== type.index() || headers.typeAt(parameter)?.index() !== type.index()
                || bindings.parameterPosition(scope, syntax.nameId(binding)) !== slot
                || bodies.useAt(parameter, context) !== "Parameter" || bodies.parameterAt(parameter) !== slot
                || bodies.useAt(binding, context) !== "ParameterName" || bodies.parameterAt(binding) !== slot) {
                throw new Error("Inconsistent parameter binding");
            }
            const end = slot + 1 === syntax.parameterCount(definition) ? annotation : syntax.parameter(definition, slot + 1);
            checkAnnotation(headers, bodies, syntax.child(parameter, 1), end.index(), context, slot, type);
        }
        checkAnnotation(headers, bodies, annotation, block.index(), context, null, body.resultType());
    }
    const root = bodies.entryFor(selected);
    if (root === null) throw new Error("No published application entry");
    return new CheckedProgram(new ProgramData(syntax, bindings, headers, bodies, root));
}
