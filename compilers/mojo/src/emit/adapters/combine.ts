import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { Error, type mut, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import type { TypeId } from "@types/rows/type-rows";
import { Binding } from "../../tree/binding.js";
import { type Expression, receiver } from "../../tree/expression.js";
import { copyBits, copyWritten, ElementTrait, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Return, type Statement } from "../../tree/statement.js";
import { conventionRead, Outcome, Parameter, type Type } from "../../tree/type.js";
import { type ExpressionId, invoke, invoke2, member, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { captureName } from "../types/environment.js";
import { fixedForm } from "../types/fixed.js";
import { valueType } from "../types/typing.js";

function method(link: mut<Link>, source: Source, child: uint32, type: TypeId, output: Id<Type>): Method {
    const body = rowAt(source.program.kernels.devices, child).body;
    const count = source.layout.bodies.code(source.program, body).body.captures.count;
    const self = link.tree.expressions.add(receiver);
    let inputs = new IdList<Expression>();
    inputs.append(member(link.tree, self, "at"));
    const wrapper = member(link.tree, self, "environment");
    for (let i: uint32 = 0; i < count; i += 1) {
        inputs.append(member(link.tree, wrapper, captureName(i)));
    }
    let signature = new IdList<Parameter>();
    for (let i: uint32 = 0; i < source.program.types.parameterCount(type); i += 1) {
        const formal = source.program.types.parameterType(type, i);
        const form = valueType(link, formal);
        const binding = link.tree.bindings.add(new Binding("value"));
        signature.append(link.tree.parameters.add(new Parameter(conventionRead, binding, form)));
        inputs.append(reference(link.tree, binding));
    }
    const routine = link.deviceRoutine(child);
    const callee = reference(link.tree, routine);
    const call = invoke(link.tree, callee, inputs);
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(new Return(call)));
    const parameters = link.tree.parameters.run(signature);
    const block = link.tree.block(statements);
    const code = new Routine(parameters, new Outcome(output, null), block, false, null);
    return new Method("call", conventionRead, null, code);
}

// Native higher-order calls receive a concrete struct. It carries the position even for a capture-free function.
export function combine(
    frame: mut<Frame>,
    source: Source,
    id: ExternalId,
    input: uint32,
    value: ExpressionId,
): ExpressionId {
    const index = frame.link.gpu.device;
    if (index === null) {
        throw new Error("A device callback on the host");
    }
    const instance = rowAt(source.program.kernels.devices, index);
    const child = instance.calls.lookup(frame.current.position, input + 1);
    const fixed = instance.functions.lookup(frame.current.position, input + 1);
    if (child === null || fixed === null) {
        throw new Error("Missing device callback instance");
    }
    const signature = source.program.external(id).signature;
    const type = source.program.input(source.program.at(signature.inputs, input)).type;
    const bound = frame.link.names.functions.deviceTrait(id, input);
    const trait = frame.link.library(bound.module, bound.name);
    const output = valueType(frame.link, source.program.types.resultType(type));
    const associated = new ElementTrait(trait, output, "T", null);
    const module = frame.link.gpu.provider;
    const at = frame.link.library(module, "At");
    const position = frame.link.plain(at);
    const environment = fixedForm(frame.link, fixed);
    const copies = frame.link.gpu.needsPacking(environment.position) ? copyWritten : copyBits;
    const form = new StructForm(false, false, copies, null, associated);
    let fields = new IdList<StructField>();
    fields.append(frame.link.tree.fields.add(new StructField("at", position)));
    fields.append(frame.link.tree.fields.add(new StructField("environment", environment)));
    let methods = new IdList<Method>();
    const call = method(frame.link, source, child, type, output);
    methods.append(frame.link.tree.methods.add(call));
    const binding = frame.link.tree.bindings.add(new Binding("DeviceCallback"));
    const data = frame.link.tree.fields.run(fields);
    const functions = frame.link.tree.methods.run(methods);
    frame.link.item(new StructItem(binding, form, data, functions, null));
    const make = reference(frame.link.tree, binding);
    const context = frame.link.gpu.at();
    return invoke2(frame.link.tree, make, context, value);
}
