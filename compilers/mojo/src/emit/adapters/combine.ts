import { type Target, Device, type Invocation } from "@program/targets/control/bodies";
import { type borrow, Error, type mut, type uint32, is } from "@platform/core";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { rowAt, rowCount } from "@platform/list";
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
import type { ExternalKey } from "@core/storage/key";
import { captureName } from "../types/environment.js";
import { fixedForm } from "../types/fixed.js";
import { valueType } from "../types/typing.js";

function method(link: mut<Link>, child: uint32, type: TypeId, output: Id<Type>): Method {
    const device = link.layout.selected.body(child, new Device());
    const count = rowCount(device.signature.captures);
    const self = link.tree.expressions.add(receiver);
    let inputs = new IdList<Expression>();
    inputs.append(member(link.tree, self, "at"));
    const wrapper = member(link.tree, self, "environment");
    for (let i: uint32 = 0; i < count; i += 1) {
        inputs.append(member(link.tree, wrapper, captureName(i)));
    }
    let signature = new IdList<Parameter>();
    for (let i: uint32 = 0; i < link.program.types.parameterCount(type); i += 1) {
        const formal = link.program.types.parameterType(type, i);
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
export function combine(frame: mut<Frame>, call: Invocation, input: uint32, value: ExpressionId): ExpressionId {
    const id: borrow<Target> = call.target;
    if (!is<Id<ExternalKey>>(id)) {
        throw new Error("Device callback requires a native call");
    }
    const suppliers = rowAt(call.suppliers, input);
    if (suppliers === null || rowCount(suppliers) !== 1) {
        throw new Error("Expected a closed device callback");
    }
    const child = rowAt(suppliers, 0).invocation;
    const device = frame.link.layout.selected.body(child, new Device());
    const signature = frame.link.program.external(id).signature;
    const type = frame.link.program.input(frame.link.program.at(signature.inputs, input)).type;
    const bound = frame.link.names.functions.deviceTrait(id, input);
    const trait = frame.link.library(bound.module, bound.name);
    const result = frame.link.program.types.resultType(type);
    const output = valueType(frame.link, result);
    const associated = new ElementTrait(trait, output, "T", null);
    const module = frame.link.gpu.provider;
    const at = frame.link.library(module, "At");
    const position = frame.link.plain(at);
    const environment = fixedForm(frame.link, child);
    const copies = frame.link.gpu.needsPacking(environment.position) ? copyWritten : copyBits;
    const form = new StructForm(false, false, copies, null, associated);
    let fields = new IdList<StructField>();
    fields.append(frame.link.tree.fields.add(new StructField("at", position)));
    fields.append(frame.link.tree.fields.add(new StructField("environment", environment)));
    let methods = new IdList<Method>();
    const action = method(frame.link, child, type, output);
    methods.append(frame.link.tree.methods.add(action));
    const binding = frame.link.tree.bindings.add(new Binding("DeviceCallback"));
    const data = frame.link.tree.fields.run(fields);
    const functions = frame.link.tree.methods.run(methods);
    frame.link.item(new StructItem(binding, form, data, functions, null));
    const make = reference(frame.link.tree, binding);
    const context = frame.link.gpu.at();
    return invoke2(frame.link.tree, make, context, value);
}
