import { requirePresent } from "../diag/index.js";
import type { LocalId } from "../ids/contract.js";
import type { CallExpression, Expression, NewExpression, NodeHeader } from "../ir-hir/contract.js";
import { isCalleeWrapper, unparenthesizedExpression } from "../ir-hir/index.js";
import type { MirCallArgument, MirOperand } from "../ir-mir/contract.js";
import type { TirSelectedArguments, TypedApplication, TypedPhase, TypedValue } from "../ir-tir/contract.js";
import { callArgumentOperation } from "../ir-tir/index.js";
import type { NativeResultLocation, PassingMode, Signature } from "../ir-types/contract.js";
import type { Lowering, Work } from "./model.js";
import { callerDefect, executingValue, failure, localFromSource, notLoweredYet, siteOf, workNode } from "./model.js";
import { classQualifierEffects, exposeLocal, held, holdReceiver, popOperand, pushOperand, readPlace, saveBeforeControl, temporary, tupleElementPlace } from "./operands.js";
import { emitStatement, enterBlock, newBlock, newPlace, placeOfLocal, placeOfStatic, terminate } from "./state.js";
import { unwindToHandler } from "./bindings.js";
import { beginNativeArray } from "./array-initialization.js";
import { checkVoidConsumer, emitPlaceCheck, finishVoidConsumer, writeOperation } from "./operations.js";

export function enterNativeConstruction(lowering: Lowering, node: NewExpression<TypedPhase>, selected: TypedApplication): boolean {
  const application = selected.application.kind === "decided" ? selected.application.decision : null;
  if (application === null || "kind" in application || application.receiver !== null || application.callee.activation !== null
    || application.callee.decision.api.role !== "api-signature" || selected.operation !== null)
    return callerDefect("a native construction retains its actual declared endpoint", node.origin);
  const decision = application.callee.decision;
  const signature = lowering.signatureOf(decision.completion.signature);
  const carrier = lowering.typeOf(decision.result);
  const qualifier = unparenthesizedExpression<TypedPhase>(node.expression);
  if (signature.kind !== "construct" || signature.result !== decision.result || carrier.kind !== "declared"
    || carrier.facet !== "instance" || qualifier.kind !== "Identifier" || qualifier.tsonic.role !== "value"
    || qualifier.tsonic.resolution.kind !== "definition" || qualifier.tsonic.resolution.definition !== carrier.definition)
    return callerDefect("a native construction retains the actual declared class and constructor result", node.origin);
  const transport = { arguments: application.arguments, parameters: decision.parameters, signature: signature.id };
  lowering.work.push({ kind: "call", node, selected: transport, callee: application.callee });
  return scheduleCallArguments(lowering, node, transport, signature, node.arguments?.nodes);
}

export function enterCall(lowering: Lowering, node: CallExpression<TypedPhase>, selected: TypedApplication, location?: NativeResultLocation): boolean {
  if (selected.application.kind !== "decided") return callerDefect("a deferred call application", node.origin);
  const application = selected.application.decision;
  if (location !== undefined && ("kind" in application || application.callee.activation !== null
    || application.callee.decision.api.role !== "api-signature" || selected.operation !== null))
    return callerDefect("a returned location requires its selected native bodyless call", node.origin);
  const signature = lowering.signatureOf(application.callee.decision.completion.signature);
  if (signature.kind !== "call")
    return callerDefect("an application has another selected invocation kind", node.origin);
  const list = node.arguments;
  if (list !== null && "kind" in list) return callerDefect("a layout quotation is not a runtime call argument", node.origin);
  const transport = { arguments: application.arguments, parameters: application.callee.decision.parameters,
    signature: application.callee.decision.completion.signature };
  if (selected.operation !== null) {
    const operation = selected.operation;
    if (operation.kind !== "decided" || "kind" in application || application.receiver !== null || application.callee.activation !== null)
      return callerDefect("a selected source operation requires its actual direct bodyless call", node.origin);
    const decision = operation.decision.decision;
    const role = decision.operation.kind;
    if (role === "unsafe-context" && decision.operands.length === 0) {
      validateCallArguments(node, transport, signature, list?.nodes);
      const next = requirePresent(lowering.work.at(-1), failure("an unsafe marker must have its actual void consumer", node.origin));
      checkVoidConsumer(lowering, next, decision.result, node);
      finishVoidConsumer(lowering, next);
      return true;
    }
    if (role === "unsafe-context" && decision.operands.length === 1)
      return scheduleCallArguments(lowering, node, transport, signature, list?.nodes);
    if (role !== "pointer-address" && role !== "pointer-read" && role !== "pointer-write")
      return notLoweredYet("a call with a selected operation", node.origin);
    const unary = role !== "pointer-write";
    if (operation.decision.permissionScope === null || decision.operands.length !== (unary ? 1 : 2)
      || signature.parameters.length !== decision.operands.length
      || !signature.parameters.every((parameter, position) => parameter.passing === "by-value" && parameter.type === decision.operands[position]))
      return callerDefect("a native memory operation needs its selected formals and the source permission scope", node.origin);
    lowering.work.push({ kind: "operation", node, operation: operation.decision, form: unary ? "unary" : "binary" });
    if (role === "pointer-address") {
      const operand = validateCallArguments(node, transport, signature, list?.nodes);
      const actual = list?.nodes[0];
      if (operand.end !== 1 || operand.authoredEnd !== 1 || actual === undefined || actual.kind === "SpreadElement"
        || transport.parameters[0]?.kind !== "argument")
        return callerDefect("a native address requires its one actual storage operand without conversion", node.origin);
      lowering.work.push({ kind: "argument-place", node: actual });
      return true;
    }
    return scheduleCallArguments(lowering, node, transport, signature, list?.nodes);
  }
  if ("kind" in application && application.kind === "indirect") {
    if (node.expression.id !== application.callee.operand || signature.receiver !== null)
      return callerDefect("an indirect call requires its actual typed callable operand and no receiver", node.origin);
    lowering.work.push({ kind: "call", node, selected: transport, callee: application.callee });
    if (!scheduleCallArguments(lowering, node, transport, signature, list?.nodes)) return false;
    lowering.work.push({ kind: "hold-call-operand", node: node.expression }, { kind: "expression", node: node.expression });
    return true;
  }
  let callee = node.expression;
  while (isCalleeWrapper<TypedPhase>(callee)) callee = callee.expression;
  if ("kind" in application) {
    const slot = application.callee;
    if (callee.kind !== "PropertyAccessExpression" || callee.expression.id !== slot.receiver || callee.expression.kind === "SuperKeyword"
      || callee.tsonic.role !== "value" || callee.tsonic.selection.kind !== "decided")
      return callerDefect("a virtual call requires its actual selected receiver operand", node.origin);
    const member = callee.tsonic.selection.decision.decision;
    if (member.location.kind !== "method" || member.location.call.body !== lowering.body.body
      || member.location.call.node !== node.id || member.primary !== slot.decision.api.declaration)
      return callerDefect("a virtual call requires its actual checked method slot", node.origin);
    lowering.work.push({ kind: "call", node, selected: transport, callee: slot });
    if (!scheduleCallArguments(lowering, node, transport, signature, list?.nodes)) return false;
    lowering.work.push({ kind: "expression", node: callee.expression });
    return true;
  }
  const qualifier = application.receiver;
  let effects: readonly Expression<TypedPhase>[] | null = null;
  if (qualifier !== null) {
    const member = callee.kind === "PropertyAccessExpression" && callee.tsonic.role === "value"
      && callee.tsonic.selection.kind === "decided" ? callee.tsonic.selection.decision.decision : null;
    if (callee.kind !== "PropertyAccessExpression" || callee.expression.id !== qualifier.node || signature.receiver !== null
      || member?.location.kind !== "method" || member.location.call.body !== lowering.body.body || member.location.call.node !== node.id
      || member.primary !== application.callee.decision.api.declaration)
      return callerDefect("a method call must retain its selected member and actual receiver occurrence", node.origin);
    if ("kind" in qualifier) {
      if (qualifier.kind === "lexical-base") {
        const subject = callee.expression;
        const lexical = lowering.body.receiver;
        if (subject.kind !== "SuperKeyword" || subject.tsonic.role !== "super" || lexical === undefined || lexical.role === "object-method" || lowering.receiver === null
          || subject.tsonic.owner !== lexical.declaration.owner || subject.tsonic.base !== qualifier.carrier
          || subject.tsonic.type !== lexical.storage || application.callee.activation === null)
          return callerDefect("a base method call must use the lexical receiver and the selected implementation", node.origin);
        const place = placeOfLocal(lowering.state, lowering.receiver);
        if (place === null) return false;
        pushOperand(lowering, held(place, lexical.storage, siteOf(lowering.body, subject)));
        lowering.work.push({ kind: "call", node, selected: transport, callee: application.callee, boundReceiver: lexical.storage });
        return scheduleCallArguments(lowering, node, transport, signature, list?.nodes);
      }
      const holding = lowering.typeOf(qualifier.carrier);
      if (application.callee.activation !== null || application.callee.decision.api.role !== "api-signature"
        || (holding.kind === "array" ? qualifier.kind !== "bound-reference"
          : holding.kind !== "declared" || holding.facet !== "instance" || holding.extent !== null))
        return callerDefect("a bound native method call needs its actual declared endpoint and carrier", node.origin);
      lowering.work.push({ kind: "call", node, selected: transport, callee: application.callee, boundReceiver: qualifier.carrier,
        ...(location === undefined ? {} : { location }) });
      if (!scheduleCallArguments(lowering, node, transport, signature, list?.nodes)) return false;
      if (qualifier.kind === "bound-place") lowering.work.push({ kind: "receiver-place", node: callee.expression });
      else lowering.work.push({ kind: "hold-call-operand", node: callee.expression }, { kind: "expression", node: callee.expression });
      return true;
    }
    if (qualifier.sequenceTerminal !== null) effects = classQualifierEffects(callee.expression, qualifier.sequenceTerminal);
  }
  if (qualifier === null) {
    const { advertised, api } = application.callee.decision;
    if (callee.kind === "PropertyAccessExpression" && callee.tsonic.role === "namespace-call-designator") {
      if (callee.tsonic.declaration !== advertised.declaration || callee.questionDotToken !== null || signature.receiver !== null
        || callee.expression.kind !== "Identifier" || callee.expression.tsonic.role !== "binding-name"
        || callee.name.kind !== "Identifier" || callee.name.tsonic.role !== "property-name")
        return callerDefect("a namespace call needs its actual selected export, not a runtime receiver", node.origin);
    } else {
      if (callee.kind !== "Identifier" || callee.tsonic.role !== "value" || callee.tsonic.resolution.kind !== "definition")
        return callerDefect("a direct call needs its actual named declaration or class qualifier", node.origin);
      if (callee.tsonic.resolution.definition !== api.declaration) {
        const carrier = lowering.typeOf(callee.tsonic.type);
        if (application.callee.activation !== null || api.body !== null || api.role !== "api-signature"
          || carrier.kind !== "callable" || !carrier.calls.includes(advertised.signature)
          || lowering.signatureOf(advertised.signature).declaration !== api.declaration)
          return callerDefect("a direct call target differs from its selected declaration", node.origin);
      }
    }
  }
  lowering.work.push({ kind: "call", node, selected: transport, callee: application.callee,
    ...(location === undefined ? {} : { location }) });
  if (!scheduleCallArguments(lowering, node, transport, signature, list?.nodes)) return false;
  if (effects !== null) for (let position = effects.length - 1; position >= 0; position -= 1) {
    const operand = requirePresent(effects[position], failure("a class qualifier sequence is sparse", node.origin));
    lowering.work.push({ kind: "discard", node: operand, read: null }, { kind: "expression", node: operand });
  }
  return true;
}

export function holdCallOperand(lowering: Lowering, node: Expression<TypedPhase>): boolean {
  const value = popOperand(lowering, failure("A call requires its actual evaluated target operand", node.origin));
  const slot = holdReceiver(lowering, value);
  if (slot === null) return false;
  pushOperand(lowering, held(slot, value.storage, value.site));
  return true;
}

export function scheduleCallArguments(lowering: Lowering, node: CallExpression<TypedPhase> | NewExpression<TypedPhase>,
  selected: TirSelectedArguments, signature: Signature, arguments_: readonly Expression<TypedPhase>[] | undefined): boolean {
  const { parameters } = selected;
  let { end, authoredEnd } = validateCallArguments(node, selected, signature, arguments_);
  const rest = parameters.at(-1);
  let shared = false;
  if (rest?.kind === "array-rest") {
    if (arguments_ === undefined) return callerDefect("a rest call has no authored argument vector", node.origin);
    const fixed = parameters[end - 1];
    shared = (fixed?.kind === "argument" || fixed?.kind === "converted-argument" || fixed?.kind === "sum-argument") && fixed.component !== null
      && fixed.argument === authoredEnd && rest.arguments[0] === authoredEnd;
    if (shared) authoredEnd += 1;
    lowering.work.push({ kind: "call-rest", node, arguments: arguments_, mapping: rest, shared });
  }
  for (let position = authoredEnd - 1; position >= 0; position -= 1) {
    const argument = requirePresent(arguments_?.[position], failure("a call argument list contains a hole", node.origin));
    const tail = end;
    for (; end > 0; end -= 1) {
      const mapping = parameters[end - 1];
      if ((mapping?.kind !== "argument" && mapping?.kind !== "returned-location" && mapping?.kind !== "reference-argument"
        && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument")
        || mapping.argument !== position) break;
    }
    const count = tail - end;
    if (argument.kind === "SpreadElement") {
      if (count === 0 && (!("role" in argument.tsonic) || argument.tsonic.role !== "finite-call-argument"))
        return notLoweredYet("a spread call argument", argument.origin);
      for (let index = 0; index < count; index += 1) {
        const slot = parameters[end + index];
        if (slot?.kind !== "argument" && slot?.kind !== "converted-argument" && slot?.kind !== "sum-argument" || slot.component !== index || slot.passing !== "by-value")
          return callerDefect("a finite call spread must retain its ordered selected value slots", argument.origin);
      }
      lowering.work.push(count === 0 ? { kind: "discard", node: argument, read: null }
        : { kind: "call-spread", node: argument, invocation: node, selected, first: end, count,
          shared: shared && position === authoredEnd - 1 });
      lowering.work.push({ kind: "expression", node: argument.expression });
      continue;
    }
    if (count !== 1) return callerDefect("a call has source arguments absent from its selection", argument.origin);
    const mapping = parameters[end];
    if (mapping?.kind === "converted-argument" || mapping?.kind === "sum-argument") {
      const operation = callArgumentOperation(parameters, selected.arguments, end);
      if (operation === null) return callerDefect("a call conversion requires its actual selected scalar operand", argument.origin);
      lowering.work.push({ kind: "operation", node, operation, form: "convert", to: operation.decision.result, operand: argument.id });
    }
    if (mapping?.kind === "returned-location") lowering.work.push({ kind: "argument-place", node: argument,
      location: mapping.location, passing: mapping.passing });
    else if (mapping?.kind === "argument" && mapping.passing !== "by-value" && mapping.passing !== "move")
      lowering.work.push({ kind: "argument-place", node: argument, passing: mapping.passing });
    else lowering.work.push({ kind: "expression", node: argument });
  }
  if (end !== 0) return callerDefect("a call argument differs from its actual selected mapping", node.origin);
  return true;
}

function validateCallArguments(node: CallExpression<TypedPhase> | NewExpression<TypedPhase>, transport: TirSelectedArguments,
  signature: Signature, arguments_: readonly Expression<TypedPhase>[] | undefined): { readonly end: number; readonly authoredEnd: number } {
  const { parameters } = transport;
  if (parameters.length !== transport.arguments.length)
    return notLoweredYet("a call with unmatched argument and parameter inventories", node.origin);
  let provided = 0;
  let authoredEnd = arguments_?.length ?? 0;
  for (let position = parameters.length - 1; position >= 0; position -= 1) {
    const selected = requirePresent(transport.arguments[position], failure("a call has no selected argument", node.origin));
    const mapping = requirePresent(parameters[position], failure("a call has no selected parameter", node.origin));
    if (selected.parameter !== position || mapping.parameter !== position)
      return callerDefect("a call argument differs from its actual selected mapping", node.origin);
    if (mapping.kind === "array-rest") {
      const formal = signature.parameters[position];
      if (position !== parameters.length - 1 || formal?.kind !== "rest" || formal.type !== mapping.plan.result
        || formal.passing !== "by-value" || mapping.passing !== "by-value"
        || mapping.arguments.length > authoredEnd
        || (selected.kind === "rest" ? selected.parts.length !== mapping.arguments.length
          : selected.kind !== "omitted" || selected.value.kind !== "empty-rest" || mapping.arguments.length !== 0))
        return callerDefect("a rest call requires its actual staged array and final physical formal", node.origin);
      authoredEnd -= mapping.arguments.length;
      for (let part = 0; part < mapping.arguments.length; part += 1) {
        if (mapping.arguments[part] !== authoredEnd + part)
          return callerDefect("a rest call retains its actual authored suffix", node.origin);
      }
      continue;
    }
    if (selected.kind === "omitted") {
      if (provided !== 0) return callerDefect("an omitted call argument precedes a supplied parameter", node.origin);
      if (mapping.kind === "rest" || selected.value.kind === "empty-rest") return notLoweredYet("a rest call argument", node.origin);
      if (mapping.kind === "default" && selected.value.kind === "initializer") {
        if (mapping.initializer !== selected.value.instance.body) return callerDefect("an omitted call argument names another initializer", node.origin);
      } else if (mapping.kind === "native-default" && selected.value.kind === "native-default") {
        if (signature.parameters[position]?.type !== mapping.type) return callerDefect("a native default must retain its actual formal type", node.origin);
      } else if (!(mapping.kind === "omitted" && selected.value.kind === "absence"))
        return callerDefect("an omitted call argument differs from its selected default", node.origin);
      if (signature.parameters[position]?.acceptsOmission !== true)
        return callerDefect("an omitted call argument lacks its selected omission capability", node.origin);
      continue;
    }
    if (selected.kind !== "provided" || mapping.kind !== "argument" && mapping.kind !== "returned-location"
      && mapping.kind !== "reference-argument" && mapping.kind !== "converted-argument" && mapping.kind !== "sum-argument")
      return notLoweredYet("a call with omitted, rest or expanded arguments", node.origin);
    const authored = arguments_?.[mapping.argument];
    const spread = authored?.kind === "SpreadElement";
    if (spread && (!("role" in authored.tsonic) || authored.tsonic.role !== "finite-call-argument"))
      return notLoweredYet("a spread call argument", authored.origin);
    if (spread !== (mapping.component !== null)) return notLoweredYet("a call with omitted, rest or expanded arguments", node.origin);
    if (authored === undefined || selected.expression !== (spread ? authored.expression.id : authored.id))
      return callerDefect("a call argument differs from its actual selected mapping", node.origin);
    provided += 1;
  }
  return { end: provided, authoredEnd };
}

export function beginCallRest(lowering: Lowering, { node, arguments: arguments_, mapping, shared }:
  Extract<Work, { readonly kind: "call-rest" }>): boolean {
  return beginNativeArray(lowering, node, mapping.plan, mapping.arguments.length, position => {
    const argument = mapping.arguments[position];
    return argument === undefined ? undefined : arguments_[argument];
  }, shared);
}

export function finishCallSpread(lowering: Lowering, { node, invocation, selected, first, count, shared }:
  Extract<Work, { readonly kind: "call-spread" }>): boolean {
  const source = popOperand(lowering, failure("a call spread completed without its actual operand", node.origin));
  const tuple = lowering.typeOf(source.storage);
  if (tuple.kind !== "tuple" || (shared ? tuple.elements.length <= count : tuple.elements.length !== count) || source.operand.kind !== "place")
    return callerDefect("a finite call spread requires its evaluated tuple place and exact selected slots", node.origin);
  const site = siteOf(lowering.body, node);
  for (let index = 0; index < count; index += 1) {
    const slot = tuple.elements[index];
    if (slot?.kind !== "required") return callerDefect("a finite call spread requires its actual required tuple slot", node.origin);
    const mapping = selected.parameters[first + index];
    if (mapping?.kind !== "argument" && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument" || mapping.component !== index)
      return callerDefect("a finite call spread requires its actual selected projection", node.origin);
    const place = tupleElementPlace(lowering, source.operand.place, index, slot.type, site);
    if (place === null) return false;
    const conversion = mapping.kind === "converted-argument" ? mapping.conversion : mapping.kind === "sum-argument" ? mapping.injection : null;
    if (conversion === null) {
      const value = readPlace(lowering, place, slot.type, site);
      if (value === null) return false;
      pushOperand(lowering, value);
    } else {
      if (conversion.from !== slot.type) return callerDefect("a tuple slot conversion requires its actual source type", node.origin);
      const operation = callArgumentOperation(selected.parameters, selected.arguments, first + index);
      if (operation === null) return callerDefect("a tuple slot conversion requires its actual selected operation", node.origin);
      if (!writeOperation(lowering, invocation, operation, { kind: "place", place }, null, conversion.to, index + 1 < count ? node : null)) return false;
    }
  }
  if (shared) pushOperand(lowering, source);
  return true;
}

function nativeLocation(passing: PassingMode | undefined): boolean {
  return passing === "byref-readonly" || passing === "byref-readwrite" || passing === "byref-writeonly-must-init";
}

export function argumentPlace(lowering: Lowering, node: Expression<TypedPhase>, receiver: boolean, location?: NativeResultLocation,
  passing?: PassingMode): boolean {
  let target = node;
  let marked = false;
  for (;;) {
    if (target.kind === "ParenthesizedExpression") {
      const wrapper = executingValue(target.tsonic, target.origin);
      if (wrapper.conversion.kind !== "identity" || wrapper.narrowing !== null)
        return callerDefect("a place argument has a value conversion or narrowing", target.origin);
      target = target.expression;
    } else if (target.kind === "CallExpression" && "argumentPlacement" in target.tsonic) {
      const payload = target.tsonic;
      const { arguments: arguments_ } = target;
      if (marked || payload.argumentPlacement !== passing || payload.conversion.kind !== "identity" || payload.narrowing !== null
        || "kind" in arguments_ || arguments_.nodes.length !== 1)
        return callerDefect("an argument placement must match its selected formal and actual typed storage", target.origin);
      const operand = arguments_.nodes[0];
      if (operand === undefined || operand.kind === "SpreadElement" || operand.parent !== target.id)
        return callerDefect("an argument placement must retain its actual typed operand", target.origin);
      marked = true;
      target = operand;
    } else break;
  }
  if (location !== undefined) {
    if (target.kind !== "CallExpression" || !("operation" in target.tsonic)
      || target.tsonic.conversion.kind !== "identity" || target.tsonic.narrowing !== null)
      return callerDefect("a returned location must retain the actual call without value conversion", node.origin);
    return enterCall(lowering, target, target.tsonic, location);
  }
  let selected: TypedValue;
  let local: LocalId | undefined;
  if (target.kind === "Identifier") {
    if (target.tsonic.role !== "value") return callerDefect("a place argument without its selected value", target.origin);
    selected = target.tsonic;
    const resolution = target.tsonic.resolution;
    if (resolution.kind === "static" && !receiver && nativeLocation(passing) && resolution.aliases.length === 0) {
      if (selected.conversion.kind !== "identity" || selected.narrowing !== null)
        return callerDefect("a static place argument has a value conversion or narrowing", target.origin);
      const place = placeOfStatic(lowering.state, resolution.declaration.owner, selected.convertedType, target.origin);
      if (place === null) return false;
      pushOperand(lowering, held(place, selected.convertedType, siteOf(lowering.body, node)));
      return true;
    }
    if (target.tsonic.resolution.kind !== "local") return notLoweredYet(`a place argument resolved to a ${target.tsonic.resolution.kind}`, target.origin);
    local = localFromSource(lowering, target.tsonic.resolution.local);
  } else if (target.kind === "ThisKeyword") {
    if (target.tsonic.role !== "receiver") return callerDefect("a place argument without its selected receiver", target.origin);
    selected = target.tsonic;
    local = lowering.receiver ?? undefined;
  } else return notLoweredYet(`a place argument of kind ${target.kind}`, target.origin);
  if (selected.conversion.kind !== "identity" || selected.narrowing !== null)
    return callerDefect("a place argument has a value conversion or narrowing", target.origin);
  if (local === undefined) return callerDefect("a place argument has no local storage in the body", target.origin);
  const place = placeOfLocal(lowering.state, local);
  if (place === null) return false;
  if (receiver) exposeLocal(lowering, local);
  pushOperand(lowering, held(place, selected.convertedType, siteOf(lowering.body, node)));
  return true;
}

export function collectCallArguments(lowering: Lowering, node: NodeHeader, transport: TirSelectedArguments): readonly MirCallArgument[] {
  const arguments_: MirCallArgument[] = [];
  for (let position = transport.arguments.length - 1; position >= 0; position -= 1) {
    const selected = requirePresent(transport.arguments[position], failure("a call has no selected argument", node.origin));
    const mapping = requirePresent(transport.parameters[position], failure("a call has no selected parameter", node.origin));
    if (mapping.kind === "array-rest") {
      const value = popOperand(lowering, failure("a rest call completed without its staged array", node.origin));
      if (value.storage !== mapping.plan.result || value.operand.kind !== "place")
        return callerDefect("a rest call must consume its completed staged array place", node.origin);
      arguments_.push({ kind: "value", passing: "by-value", operand: value.operand });
      continue;
    }
    if (selected.kind === "omitted") {
      arguments_.push({ kind: "omitted" });
      continue;
    }
    if (selected.kind !== "provided" || mapping.kind !== "argument" && mapping.kind !== "returned-location"
      && mapping.kind !== "reference-argument" && mapping.kind !== "converted-argument" && mapping.kind !== "sum-argument")
      return callerDefect("a call argument differs from its actual selected mapping", node.origin);
    const value = popOperand(lowering, failure("a call completed without its argument", node.origin));
    if (mapping.kind === "reference-argument" && value.storage !== mapping.view.caller)
      return callerDefect("a reference argument retains its actual caller storage", node.origin);
    if (mapping.passing === "by-value" || mapping.passing === "move")
      arguments_.push({ kind: "value", passing: mapping.passing, operand: value.operand });
    else {
      if (value.operand.kind !== "place") return callerDefect("a place argument completed without a place", node.origin);
      const place = requirePresent(lowering.state.places[value.operand.place], failure("a place argument has no allocated storage", node.origin));
      if (place.base.kind === "local") {
        if (mapping.kind === "returned-location" && lowering.state.locals[place.base.local]?.mode !== mapping.location)
          return callerDefect("a returned location argument must keep its actual access mode", node.origin);
        if (mapping.passing !== "byref-readonly" && mapping.passing !== "borrow-shared") exposeLocal(lowering, place.base.local);
      } else if (place.base.kind !== "static" || mapping.kind === "returned-location" || !nativeLocation(mapping.passing))
        return callerDefect("a place argument requires its actual local or selected native static storage", node.origin);
      arguments_.push({ kind: "place", passing: mapping.passing, place: value.operand.place });
    }
  }
  arguments_.reverse();
  return arguments_;
}

export function finishCall(lowering: Lowering, pending: Extract<Work, { readonly kind: "call" }>): boolean {
  const { node, selected, callee, location } = pending;
  const decision = callee.decision;
  const arguments_ = collectCallArguments(lowering, node, selected);
  const target = "activation" in callee && pending.boundReceiver === undefined ? null : popOperand(lowering, failure("an evaluated call completed without its actual operand", node.origin));
  let receiver: Extract<MirOperand, { readonly kind: "place" }> | null = null;
  if ("receiver" in callee || pending.boundReceiver !== undefined) {
    if (target?.operand.kind !== "place" || target.storage !== ("receiver" in callee ? callee.carrier : pending.boundReceiver))
      return callerDefect("a method must retain its actual evaluated receiver place", node.origin);
    receiver = target.operand;
  }
  if (!saveBeforeControl(lowering, true, true)) return false;
  const site = siteOf(lowering.body, node);
  let operand = target?.operand;
  if ("operand" in callee && callee.presence !== undefined) {
    const { presence } = callee;
    if (operand?.kind !== "place" || target?.storage !== presence.source)
      return callerDefect("a nullable invocation requires its previously evaluated callable operand", node.origin);
    const present = newPlace(lowering.state, { kind: "checked", place: operand.place, projection: { kind: "refined" }, tir: site.tir }, presence.result, node.origin);
    if (present === null || !emitPlaceCheck(lowering, node, present, presence.failure, node)) return false;
    operand = { kind: "place", place: present };
  }
  const type = lowering.typeOf(decision.result);
  const returnsVoid = type.kind === "intrinsic" && type.intrinsic === "void";
  const nextWork = requirePresent(lowering.work.at(-1), failure("a call was evaluated with nothing to consume it", node.origin));
  if (returnsVoid) checkVoidConsumer(lowering, nextWork, decision.result, node);
  const needsDestination = !returnsVoid && nextWork.kind !== "discard";
  const forwarding = "forwarding" in callee ? callee.forwarding : undefined;
  const physical = forwarding === undefined ? decision.result : forwarding.physical;
  if (location !== undefined && (!needsDestination || forwarding !== undefined))
    return callerDefect("a returned location must be retained at its own call", node.origin);
  const result = needsDestination ? temporary(lowering, physical, site, null, location) : null;
  if (needsDestination && result === null) return false;
  const next = newBlock(lowering.state, siteOf(lowering.body, workNode(nextWork)));
  if (next === null) return false;
  const unwind = unwindToHandler(lowering, node);
  if (unwind === null) return false;
  terminate(lowering.state, { ...site, kind: "call", callee: "receiver" in callee ? { kind: "virtual", slot: callee }
    : "operand" in callee ? { kind: "indirect", operand: requirePresent(operand, failure("An indirect call retains its evaluated target", node.origin)),
      resolution: callee } : { kind: "direct", resolution: callee }, receiver,
    arguments: arguments_, destination: result, next, unwind, step: null });
  enterBlock(lowering.state, next);
  if (result !== null) {
    if (forwarding === undefined) pushOperand(lowering, held(result, decision.result, site));
    else {
      const projected = temporary(lowering, decision.result, site);
      if (projected === null || !emitStatement(lowering.state, { ...site, kind: "assign", place: projected, step: null, value: {
        kind: "convert", to: decision.result, operand: { kind: "place", place: result }, operation: {
          permissionScope: null, decision: { kind: "selected", operation: { kind: "native-sum-projection", from: physical, to: decision.result },
            operands: [physical], result: decision.result, execution: { kind: "pure" } },
        },
      } })) return false;
      pushOperand(lowering, held(projected, decision.result, site));
    }
  } else {
    finishVoidConsumer(lowering, nextWork);
  }
  return true;
}
