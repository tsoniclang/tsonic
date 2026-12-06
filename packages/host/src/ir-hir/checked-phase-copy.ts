import type { DefId, LocalId, TyId } from "../ids/contract.js";
import type {
  CapturedFact, CheckedClosure, CheckedContentImage, CheckedEnum, CheckedEnumMember, CheckedExport, CheckedExportAssignment, CheckedExportBinding, CheckedImport, CheckedModule,
  CheckedNamespace, CheckedNamespaceExport, CheckedProperty, CheckedStaticBlock, CheckedAggregate, CheckedApplication, CheckedBinary, CheckedBinding, CheckedBindingList, CheckedCallable,
  CheckedCallableType, CheckedClass, CheckedClassExpression, CheckedDeclarationFacts, CheckedExpression, CheckedFieldSelector, CheckedInstantiation, CheckedIteration,
  CheckedElement, CheckedKeyword, CheckedLiteral, CheckedMember, CheckedName, CheckedPhase, CheckedProjection, CheckedProtocol, CheckedType,
  CheckedTypeAlias, CheckedTypeParameter, CheckedUnary, CheckedValue, CheckedVariable, CheckedPatternVariable, CopyCheckedContent, CopyCheckedModule, HirApplication,
  HirArgument, HirAuthoredOffers, HirBody, HirCandidate, HirCandidateList, HirCheckerViews, HirConstructSelection, HirCoreCapture, HirCoreCarrier, HirDiagnosticRoot,
  HirLocal, HirMemoryFieldCapture, HirMemoryGeometryCapture, HirMemoryLayoutCapture, HirObservationCapture,
  HirIteration, HirIterationAtom, HirIteratorCall, HirIteratorClose, HirIteratorExecution, HirIteratorRead, HirIteratorResultArm,
  HirExecutionChannel, HirProtocolFact, HirStoragePlace, HirSuspension, ProjectCheckedContent, ProofObligation, SyntaxCopyResult, SyntaxForest, SyntaxImage, SyntaxPhaseCopy, SyntaxRootSlot, SyntaxWalkAdmission,
} from "./contract.js";
import type { InvariantFailure } from "../diag/contract.js";
import { requirePresent, throwInvariant } from "../diag/index.js";
import { copied, holdSyntaxPayload } from "./copy-node.js";
import { createSyntaxCopyState } from "./copy-syntax.js";
import { createSyntaxForest } from "./walk.js";

const missingEvidence: InvariantFailure = { owner: "ir-hir", query: null, origin: null,
  message: "A checked projection must have complete dense evidence and use its actual admitted roots." };

function following<Before, After, Stop>(result: SyntaxCopyResult<Before, Stop>,
  next: (value: Before) => SyntaxCopyResult<After, Stop>,
): SyntaxCopyResult<After, Stop> {
  return result.kind === "refused" ? result : next(result.value);
}

function isNonempty<Value>(rows: readonly Value[]): rows is readonly [Value, ...Value[]] {
  return rows.length !== 0;
}

function checkedProjector<Stop>(project: CheckedProjection<Stop>) {
  function admit<Value>(work: number, records: number, build: () => SyntaxCopyResult<Value, Stop>): SyntaxCopyResult<Value, Stop> {
    const stop = project.admit(work, records);
    return stop === null ? build() : { kind: "refused", stop };
  }

  function captured<Value>(field: CapturedFact<Value>,
    map: (value: Value) => SyntaxCopyResult<Value, Stop>,
  ): SyntaxCopyResult<CapturedFact<Value>, Stop> {
    return admit<CapturedFact<Value>>(1, 0, () => {
      if (field.kind === "unavailable") return copied(field);
      return admit(1, 1, () => following(map(field.value), value => copied({ kind: "available", value })));
    });
  }

  function vector<In, Out>(values: readonly In[], map: (row: In) => SyntaxCopyResult<Out, Stop>): SyntaxCopyResult<readonly Out[], Stop> {
    return admit(1, 1, () => {
      const result: Out[] = [];
      const length = values.length;
      for (let index = 0; index < length; index += 1) {
        const row = admit(1, 0, () => map(requirePresent(values[index], missingEvidence)));
        if (row.kind === "refused") return row;
        result.push(row.value);
      }
      return copied(result);
    });
  }

  function optional<Value>(map: (value: Value) => SyntaxCopyResult<Value, Stop>):
    (value: Value | null) => SyntaxCopyResult<Value | null, Stop> {
    return value => value === null ? copied(null) : map(value);
  }

  const optionalType = optional(project.type);
  const optionalSignature = optional(project.signature);

  function views(row: HirCheckerViews): SyntaxCopyResult<HirCheckerViews, Stop> {
    return admit(3, 1, () => following(captured(row.read, project.type), read =>
      following(captured(row.declared, optionalType), declared =>
        following(captured(row.contextual, optionalType), contextual => copied({ read, declared, contextual })))));
  }

  function storage(row: HirStoragePlace): SyntaxCopyResult<HirStoragePlace, Stop> {
    return admit(4, 1, () => following(captured(row.read, project.type), read =>
      following(captured(row.write, optionalType), write => copied({ base: row.base, step: row.step, read, write }))));
  }

  function geometry(row: HirMemoryGeometryCapture): SyntaxCopyResult<HirMemoryGeometryCapture, Stop> {
    return admit(9, 1, () => following(captured(row.source, project.type), source => copied({
      source, dataLayoutExpression: row.dataLayoutExpression, dataLayout: row.dataLayout,
      byteSizeExpression: row.byteSizeExpression, byteSize: row.byteSize, byteAlignmentExpression: row.byteAlignmentExpression,
      byteAlignment: row.byteAlignment, strideExpression: row.strideExpression, stride: row.stride,
    })));
  }

  function memory(row: HirMemoryLayoutCapture | HirMemoryFieldCapture): SyntaxCopyResult<HirMemoryLayoutCapture | HirMemoryFieldCapture, Stop> {
    return admit<HirMemoryLayoutCapture | HirMemoryFieldCapture>(1, 0, () => {
      switch (row.kind) {
        case "data-layout": return admit(6, 1, () => following(captured(row.bindings, project.bindings), bindings => copied({
          kind: "data-layout", occurrence: row.occurrence, bindings, declaration: row.declaration, fingerprint: row.fingerprint,
          byteOrder: row.byteOrder, addressWidth: row.addressWidth,
        })));
        case "value": return admit(5, 1, () => following(captured(row.bindings, project.bindings), bindings =>
          following(geometry(row.geometry), ready => copied({
            kind: "value", occurrence: row.occurrence, bindings, geometry: ready, fieldExpressions: row.fieldExpressions, fields: row.fields,
          }))));
        case "array": return admit(8, 1, () => following(captured(row.bindings, project.bindings), bindings =>
          following(geometry(row.geometry), ready => copied({
            kind: "array", occurrence: row.occurrence, bindings, geometry: ready, extentExpression: row.extentExpression,
            length: row.length, runtimeBase: row.runtimeBase, elementExpression: row.elementExpression, element: row.element,
          }))));
        case "field": return admit(11, 1, () => following(captured(row.bindings, project.bindings), bindings =>
          following(captured(row.source, project.type), source => following(captured(row.value, project.type), value => copied({
            kind: "field", occurrence: row.occurrence, bindings, source, selector: row.selector, value,
            fieldLayoutExpression: row.fieldLayoutExpression, fieldLayout: row.fieldLayout,
            byteOffsetExpression: row.byteOffsetExpression, byteOffset: row.byteOffset,
            byteAlignmentExpression: row.byteAlignmentExpression, byteAlignment: row.byteAlignment,
          })))));
      }
    });
  }

  function observation(row: HirObservationCapture): SyntaxCopyResult<HirObservationCapture, Stop> {
    return admit(9, 1, () => following(captured(row.bindings, project.bindings), bindings =>
      following(captured(row.result, project.type), result => copied({
        occurrence: row.occurrence, operation: row.operation, bindings, operand: row.operand, layout: row.layout,
        selector: row.selector, field: row.field, result, value: row.value,
      }))));
  }

  function valueFields(row: CheckedValue): SyntaxCopyResult<CheckedValue, Stop> {
    return admit(4, 1, () => following(views(row.views), views =>
      following(captured(row.place, optional(storage)), place =>
        following(captured(row.memory, optional(memory)), memory =>
          following(captured(row.observation, optional(observation)), observation => copied({ views, place, memory, observation }))))));
  }

  function carrier<Value extends HirCoreCarrier>(fields: number): (row: Value) => SyntaxCopyResult<Value, Stop> {
    return row => admit(fields, 1, () => following(project.core(row.core), core => copied({ ...row, core })));
  }

  function expression<Value extends CheckedExpression>(fields: number): (row: Value) => SyntaxCopyResult<Value, Stop> {
    return row => admit(fields, 1, () => following(project.core(row.core), core =>
      following(valueFields(row), ready => copied({ ...row, ...ready, core }))));
  }

  function name(row: CheckedName): SyntaxCopyResult<CheckedName, Stop> {
    return admit(1, 0, () => {
      switch (row.role) {
        case "value": return valueRole<CheckedName>(row, 4, (core, value) => ({ role: "value", resolution: row.resolution, core, value }));
        case "shorthand-value": return valueRole<CheckedName>(row, 5, (core, value) =>
          ({ role: "shorthand-value", resolution: row.resolution, key: row.key, core, value }));
        case "assignment-target": return admit(7, 1, () => following(project.core(row.core), core =>
          following(views(row.views), views => following(captured(row.place, storage), place => copied({ ...row, core, views, place })))));
        case "property-name": case "enum-qualifier": return carrier<CheckedName>(4)(row);
        default: return carrier<CheckedName>(3)(row);
      }
    });
  }

  function valueRole<Value>(row: HirCoreCarrier & { readonly value: CheckedValue }, fields: number,
    finish: (core: HirCoreCapture, value: CheckedValue) => Value): SyntaxCopyResult<Value, Stop> {
    return admit(fields + 2, 1, () => following(project.core(row.core), core =>
      following(valueFields(row.value), value => copied(finish(core, value)))));
  }

  function typeRole<Value extends HirCoreCarrier & { readonly type: CapturedFact<TyId> }>(row: Value, fields: number): SyntaxCopyResult<Value, Stop> {
    return admit(fields + 2, 1, () => following(project.core(row.core), core =>
      following(captured(row.type, project.type), type => copied({ ...row, core, type }))));
  }

  function literal(row: CheckedLiteral): SyntaxCopyResult<CheckedLiteral, Stop> {
    return admit(1, 0, () => {
      switch (row.role) {
        case "value": return valueRole<CheckedLiteral>(row, 4, (core, value) => ({ role: "value", literal: row.literal, core, value }));
        case "type-literal": return typeRole(row, 4);
        case "property-name": return carrier<CheckedLiteral>(4)(row);
        default: return carrier<CheckedLiteral>(3)(row);
      }
    });
  }

  function keyword(row: CheckedKeyword): SyntaxCopyResult<CheckedKeyword, Stop> {
    return admit<CheckedKeyword>(1, 0, () => row.role === "value"
      ? valueRole<CheckedKeyword>(row, 3, checkedValueRole) : typeRole(row, 4));
  }

  function targetRole<Value extends HirCoreCarrier & {
    readonly value: CheckedValue; readonly target: CapturedFact<HirStoragePlace>;
  }>(row: Value): SyntaxCopyResult<Value, Stop> {
    return admit(7, 1, () => following(project.core(row.core), core =>
      following(valueFields(row.value), value => following(captured(row.target, storage), target => copied({ ...row, core, value, target })))));
  }

  function binary(row: CheckedBinary): SyntaxCopyResult<CheckedBinary, Stop> {
    return admit<CheckedBinary>(1, 0, () => {
      const role = row.role;
      return role === "assignment" ? targetRole(row) : valueRole<CheckedBinary>(row, 3, (core, value) => ({ role, core, value }));
    });
  }

  function checkedValueRole(core: HirCoreCapture, value: CheckedValue): { readonly role: "value"; readonly core: HirCoreCapture; readonly value: CheckedValue } {
    return { role: "value", core, value };
  }

  function unary(row: CheckedUnary): SyntaxCopyResult<CheckedUnary, Stop> {
    return admit<CheckedUnary>(1, 0, () => {
      switch (row.role) {
        case "value": return valueRole<CheckedUnary>(row, 3, checkedValueRole);
        case "update": return targetRole(row);
        case "type-literal": return typeRole(row, 4);
      }
    });
  }

  function instantiation(row: CheckedInstantiation): SyntaxCopyResult<CheckedInstantiation, Stop> {
    return admit<CheckedInstantiation>(1, 0, () => row.role === "value"
      ? valueRole<CheckedInstantiation>(row, 3, checkedValueRole) : typeRole(row, 4));
  }

  function aggregate(row: CheckedAggregate): SyntaxCopyResult<CheckedAggregate, Stop> {
    return admit<CheckedAggregate>(1, 0, () => {
      if (row.role === "value") return valueRole<CheckedAggregate>(row, 3, checkedValueRole);
      return admit(row.role === "assignment-pattern" ? 5 : 6, 1, () =>
        following(project.core(row.core), core => following(views(row.views), mapped => copied(row.role === "assignment-pattern"
          ? { role: row.role, core, views: mapped } : { role: row.role, core, call: row.call, views: mapped }))));
    });
  }

  function application(row: HirApplication): SyntaxCopyResult<HirApplication, Stop> {
    return admit(7, 1, () => following(vector(row.arguments, argument => admit<HirArgument>(1, 0, () => {
      if (argument.kind === "value") return copied(argument);
      return admit(2, 1, () => following(captured(argument.tuple, optional(tuple => vector(tuple, project.type))),
        tuple => copied({ kind: "spread", expression: argument.expression, tuple })));
    })), args => following(vector(row.typeArguments, project.type), typeArguments =>
      following(captured(row.resolvedSignature, optionalSignature), (resolvedSignature): SyntaxCopyResult<HirApplication, Stop> => {
        const { kind } = row;
        const common = () => ({ receiver: row.receiver, arguments: args, typeArguments, candidates: row.candidates, resolvedSignature });
        return kind === "construct" || kind === "base-initialization"
          ? following(optional(constructSelection)(row.selection), selection => copied({ ...common(), kind, selection }))
          : following(optional(authoredOffers)(row.authoredOffers), offers => copied({ ...common(), kind, authoredOffers: offers }));
      }))));
  }

  function constructSelection(row: HirConstructSelection): SyntaxCopyResult<HirConstructSelection, Stop> {
    return admit(5, 1, () => following(project.type(row.instance), instance =>
      following(project.signature(row.offer), offer => following(project.signature(row.originalSignature), originalSignature =>
        copied({ targetClass: row.targetClass, instance, offer, originalSignature, originalOwner: row.originalOwner })))));
  }

  function authoredOffers(row: HirAuthoredOffers): SyntaxCopyResult<HirAuthoredOffers, Stop> {
    return admit(2, 1, () => following(vector(row.declarations, declaration => admit(2, 1, () =>
      following(project.signature(declaration.signature), signature => copied({ declaration: declaration.declaration, signature })))),
      declarations => copied({ declarations, selected: row.selected })));
  }

  function applicationValue(row: CheckedApplication): SyntaxCopyResult<CheckedApplication, Stop> {
    return admit(2, 1, () => following(project.core(row.core), core => following(valueFields(row), ready =>
      following(captured(row.application, application), application => copied({ ...ready, core, application })))));
  }

  function member(row: CheckedElement): SyntaxCopyResult<CheckedElement, Stop>;
  function member(row: CheckedMember): SyntaxCopyResult<CheckedMember, Stop>;
  function member(row: CheckedMember | CheckedElement): SyntaxCopyResult<CheckedMember | CheckedElement, Stop> {
    const hasKey = "key" in row;
    return admit(hasKey ? 5 : 4, 1, () => following(project.core(row.core), core => {
      if (row.role === "enum-member" || row.role === "array-extent" || row.role === "string-extent") return following(valueFields(row.value), value =>
        copied({ role: row.role, core, value, selectedMember: row.selectedMember }));
      return following(captured(row.accessor, optional(application)), (accessor): SyntaxCopyResult<CheckedMember | CheckedElement, Stop> => {
        const origins = row.origins;
        const key = hasKey ? { key: row.key } : null;
        switch (row.role) {
          case "value": return admit(1, 0, () => following(valueFields(row.value), value =>
            copied({ role: "value", core, accessor, origins, value, ...key })));
          case "assignment-target": return admit(3, 0, () => following(views(row.views), views =>
            following(captured(row.place, storage), place =>
              copied({ role: "assignment-target", core, accessor, origins, views, place, access: row.access, ...key }))));
        }
      });
    }));
  }

  type AwaitRoute = Extract<HirProtocolFact, { readonly kind: "await" }>["route"];
  function awaitRoute(route: AwaitRoute): SyntaxCopyResult<AwaitRoute, Stop> {
    return admit<AwaitRoute>(1, 1, () => {
      switch (route.kind) {
        case "immediate": return copied({ kind: "immediate" });
        case "native-promise": return admit(2, 0, () => following(project.type(route.handle), handle =>
          copied({ kind: "native-promise", handle, depth: route.depth })));
        case "thenable": return admit(3, 0, () => following(project.signature(route.method), method =>
          following(project.signature(route.callback), callback => copied({ kind: "thenable", member: route.member, method, callback }))));
      }
    });
  }

  function protocol(row: HirProtocolFact): SyntaxCopyResult<HirProtocolFact, Stop> {
    return admit<HirProtocolFact>(1, 0, () => {
      switch (row.kind) {
        case "spread": return admit(10, 1, () =>
          following(project.type(row.iterator), iterator => following(project.type(row.element), element =>
            following(project.type(row.completion), completion => following(project.type(row.sent), sent =>
              following(project.signature(row.next), next => following(optionalSignature(row.finish), finish =>
                following(optionalSignature(row.fail), fail => copied({
                  kind: row.kind, asynchronous: row.asynchronous, subject: row.subject,
                  iterator, element, completion, sent, next, finish, fail,
                })))))))));
        case "await": return admit(3, 1, () => following(project.type(row.completion), completion =>
          following(awaitRoute(row.route), route => copied({ kind: "await", subject: row.subject, completion, route }))));
        case "yield":
        case "delegate": return admit(5, 1, () => following(project.type(row.yielded), yielded =>
          following(project.type(row.sent), sent => following(project.type(row.completion), completion =>
            copied({ kind: row.kind, subject: row.subject, yielded, sent, completion })))));
        case "dispose": return admit(3, 1, () => following(project.signature(row.signature), signature =>
          copied({ kind: "dispose", subject: row.subject, asynchronous: row.asynchronous, signature })));
      }
    });
  }

  function protocolValue(row: CheckedProtocol): SyntaxCopyResult<CheckedProtocol, Stop> {
    return admit(2, 1, () => following(project.core(row.core), core => following(valueFields(row), ready =>
      following(captured(row.protocol, protocol), protocol => copied({ ...ready, core, protocol })))));
  }

  function typeSyntax(row: CheckedType): SyntaxCopyResult<CheckedType, Stop> {
    return admit(3, 1, () => following(project.core(row.core), core =>
      following(captured(row.type, project.type), type => copied({ core, type, referencedDefinitions: row.referencedDefinitions }))));
  }

  function declarationPart(row: CheckedDeclarationFacts) {
    return admit(4, 1, () => following(project.core(row.core), core =>
      following(captured(row.memory, optional(memory)), memory => copied({ core, memory, parent: row.parent, attributes: row.attributes }))));
  }

  function callableType(row: CheckedCallableType): SyntaxCopyResult<CheckedCallableType, Stop> {
    return admit(4, 1, () => following(declarationPart(row), ready =>
      following(captured(row.type, project.type), type => following(callableEndpoints(row.signatures), signatures =>
        copied({ ...ready, definition: row.definition, type, referencedDefinitions: row.referencedDefinitions, signatures })))));
  }

  function arrow(row: CheckedClosure | CheckedFieldSelector): SyntaxCopyResult<CheckedClosure | CheckedFieldSelector, Stop> {
    return admit<CheckedClosure | CheckedFieldSelector>(1, 0, () => {
      if (!("role" in row)) return closure(row);
      return admit(9, 1, () => following(declarationPart(row), ready => following(views(row.views), selectedViews =>
        following(project.type(row.ownerType), ownerType => following(project.type(row.valueType), valueType =>
          admit(5, 1, () => following(project.bindings(row.member.bindings), bindings => copied({
            ...ready, definition: row.definition, role: row.role, call: row.call, views: selectedViews, formal: row.formal, selection: row.selection,
            ownerType, valueType, member: { ...row.member, bindings },
          }))))))));
    });
  }

  function declaration<Value extends CheckedDeclarationFacts>(fields: number): (row: Value) => SyntaxCopyResult<Value, Stop> {
    return row => admit(fields, 1, () => following(declarationPart(row), ready => copied({ ...row, ...ready })));
  }

  function callableFields<Value>(row: CheckedCallable,
    finish: (definition: DefId, parameters: CheckedCallable["parameters"], signatures: CheckedCallable["signatures"]) => Value):
    SyntaxCopyResult<Value, Stop> {
    return following(vector(row.parameters, project.parameter), parameters =>
      following(callableEndpoints(row.signatures), signatures => copied(finish(row.definition, parameters, signatures))));
  }

  function callableEndpoints(signatures: CheckedCallable["signatures"]): SyntaxCopyResult<CheckedCallable["signatures"], Stop> {
    return vector(signatures, endpoint => admit(4, 1, () =>
      following(project.signature(endpoint.signature), signature => copied({
        declaration: endpoint.declaration, role: endpoint.role, body: endpoint.body, signature,
      }))));
  }

  function callable(row: CheckedCallable): SyntaxCopyResult<CheckedCallable, Stop> {
    return admit(4, 1, () => following(declarationPart(row), ready =>
      callableFields(row, (definition, parameters, signatures) => ({ ...ready, definition, body: row.body, parameters, signatures }))));
  }

  function closure(row: CheckedClosure): SyntaxCopyResult<CheckedClosure, Stop> {
    return admit(12, 1, () => following(project.core(row.core), core => following(valueFields(row), ready =>
      callableFields(row, (definition, parameters, signatures) => ({ ...ready, core, definition, parameters, signatures,
        parent: row.parent, attributes: row.attributes, body: row.body, captures: row.captures })))));
  }

  function classFields(row: CheckedClass) {
    return admit(3, 1, () => following(vector(row.parameters, project.parameter), parameters => copied({
      definition: row.definition, members: row.members, parameters,
    })));
  }

  function classDeclaration(row: CheckedClass): SyntaxCopyResult<CheckedClass, Stop> {
    return admit(0, 1, () => following(declarationPart(row), common =>
      following(classFields(row), specific => copied({ ...common, ...specific }))));
  }

  function classExpression(row: CheckedClassExpression): SyntaxCopyResult<CheckedClassExpression, Stop> {
    return admit(2, 1, () => following(project.core(row.core), core => following(valueFields(row), common =>
      following(classFields(row), specific => copied({ ...common, ...specific, core, parent: row.parent, attributes: row.attributes })))));
  }

  function typeAlias(row: CheckedTypeAlias): SyntaxCopyResult<CheckedTypeAlias, Stop> {
    return admit(3, 1, () => following(declarationPart(row), ready =>
      following(vector(row.parameters, project.parameter), parameters =>
        following(captured(row.type, project.type), type => copied({ ...ready, definition: row.definition, parameters, type })))));
  }

  function variableFields<Value>(row: CheckedVariable, fields: number, complete: (value: CheckedVariable) => Value): SyntaxCopyResult<Value, Stop> {
    return admit(fields, 1, () => following(declarationPart(row), ready =>
      following(captured(row.declaredType, optionalType), declaredType => {
        const bound = row.inferredTypeBound;
        return following(optional((fact: NonNullable<CheckedVariable["inferredTypeBound"]>) => captured(fact, value =>
          typeof value === "number" ? project.type(value) : admit(3, 1, () => following(project.type(value.type), type =>
            following(optional((sources: readonly LocalId[]) =>
              vector(sources, copied))(value.sources), sources => copied({ type, alias: value.alias, sources }))))))(bound), inferredTypeBound =>
          copied(complete({ ...ready, declaration: row.declaration, declaredType, inferredTypeBound, initializer: row.initializer })));
      })));
  }
  const variable = (row: CheckedVariable) => variableFields(row, 4, value => value);
  const patternVariable = (row: CheckedPatternVariable) => admit(3, 1, () => following(project.core(row.core), core =>
    following(captured(row.declaredType, optionalType), declaredType => copied({ core, parent: row.parent, declaredType }))));
  const enumMember = (row: CheckedEnumMember) => variableFields(row, 5, value => ({ ...value, valueSource: row.valueSource }));

  function binding(row: CheckedBinding): SyntaxCopyResult<CheckedBinding, Stop> {
    return admit(3, 1, () => following(project.core(row.core), core =>
      following(captured(row.declaredType, optionalType), declaredType => copied({ core, declaration: row.declaration, declaredType }))));
  }

  function bindingList(row: CheckedBindingList): SyntaxCopyResult<CheckedBindingList, Stop> {
    return admit(2, 1, () => following(project.core(row.core), core =>
      following(vector(row.disposal, item => captured(item, protocol)), disposal => copied({ core, disposal }))));
  }

  function iteration(row: CheckedIteration): SyntaxCopyResult<CheckedIteration, Stop> {
    return admit(2, 1, () => following(project.core(row.core), core =>
      following(captured(row.iteration, iterationSelection), iteration => copied({ core, iteration }))));
  }

  function iteratorCall(row: HirIteratorCall): SyntaxCopyResult<HirIteratorCall, Stop> {
    return admit(4, 1, () => following(project.signature(row.signature), signature => {
      const original = row.declaringApplication;
      return following<TyId | null, HirIteratorCall, Stop>(original === null ? copied(null) : project.type(original), declaringApplication =>
        copied({ signature, member: row.member, declaration: row.declaration, declaringApplication }));
    }));
  }

  function iteratorRead(row: HirIteratorRead): SyntaxCopyResult<HirIteratorRead, Stop> {
    return admit(2, 1, () => following(project.type(row.type), type => copied({ type, declaration: row.declaration })));
  }

  function iteratorDone(row: HirIteratorResultArm["done"]): SyntaxCopyResult<HirIteratorResultArm["done"], Stop> {
    return admit<HirIteratorResultArm["done"]>(1, 0, () => {
      const kind = row.kind;
      return kind === "absent" ? copied(row) :
        admit(2, 1, () => following(iteratorRead(row.member), member => copied({ kind, member, optional: row.optional })));
    });
  }

  function iteratorResult(row: HirIteratorResultArm): SyntaxCopyResult<HirIteratorResultArm, Stop> {
    return admit(4, 1, () => following(project.type(row.type), type =>
      following(iteratorDone(row.done), done => following(optional(iteratorRead)(row.value), value =>
        copied({ type, done, mayComplete: row.mayComplete, value })))));
  }

  function iteratorClose(row: HirIteratorClose): SyntaxCopyResult<HirIteratorClose, Stop> {
    return admit<HirIteratorClose>(1, 0, () => {
      const kind = row.kind;
      return kind === "none" ? copied(row) : admit(1, 1, () => following(iteratorCall(row.call), call => copied({ kind, call })));
    });
  }

  function iteratorExecution(row: HirIteratorExecution): SyntaxCopyResult<HirIteratorExecution, Stop> {
    return admit<HirIteratorExecution>(1, 0, () => {
      const kind = row.kind;
      if (kind === "type-only") return copied(row);
      if (kind === "unavailable") return admit(1, 0, () => copied(row));
      return admit(4, 1, () => following(iteratorCall(row.acquire), acquire => following(iteratorCall(row.next), next =>
        following(vector(row.resultArms, iteratorResult), resultArms => {
          if (!isNonempty(resultArms)) return throwInvariant(missingEvidence);
          return following(iteratorClose(row.close), close => copied({ kind: "selected", acquire, next, resultArms, close }));
        }))));
    });
  }

  function iterationMechanism(row: HirIterationAtom): SyntaxCopyResult<HirIterationAtom, Stop>;
  function iterationMechanism(row: HirIteration["mechanism"]): SyntaxCopyResult<HirIteration["mechanism"], Stop>;
  function iterationMechanism(row: HirIteration["mechanism"]): SyntaxCopyResult<HirIteration["mechanism"], Stop> {
    return admit<HirIteration["mechanism"]>(1, 0, () => {
      const kind = row.kind;
      if (kind === "union")
        return admit(1, 1, () => following(vector(row.alternatives, atom => iterationMechanism(atom)), alternatives => copied({ kind, alternatives })));
      return admit<HirIterationAtom>(kind === "array-like-index" || kind === "synchronous-iterator-protocol" ? 2 : 1, 1, () =>
        following<TyId, HirIterationAtom, Stop>(project.type(row.source), source => {
          switch (kind) {
            case "array-like-index":
              return following(project.type(row.indexedElement), indexedElement => copied({ kind, source, indexedElement }));
            case "synchronous-iterator-protocol":
              return following(iteratorExecution(row.execution), execution => copied({ kind, source, execution }));
            case "string-code-unit-index": case "untyped-dynamic-iteration": return copied({ kind, source });
          }
        }));
    });
  }

  function iterationSelection(row: HirIteration): SyntaxCopyResult<HirIteration, Stop> {
    return admit(4, 1, () => following(project.type(row.iterable), iterable =>
      following(project.type(row.element), element => following(iterationMechanism(row.mechanism), mechanism =>
        copied({ subject: row.subject, iterable, element, mechanism })))));
  }

  function typeParameter(row: CheckedTypeParameter): SyntaxCopyResult<CheckedTypeParameter, Stop> {
    return admit(2, 1, () => following(declarationPart(row), ready =>
      following(project.parameter(row.parameter), parameter => copied({ ...ready, definition: row.definition, parameter }))));
  }

  function local(row: HirLocal): SyntaxCopyResult<HirLocal, Stop> {
    return admit(7, 1, () => following(captured(row.checkerSlot, project.type), checkerSlot => copied({
      id: row.id, declaration: row.declaration, name: row.name, role: row.role, checkerSlot,
      capturedFrom: row.capturedFrom, mutable: row.mutable,
    })));
  }

  function candidate(row: HirCandidate): SyntaxCopyResult<HirCandidate, Stop> {
    return admit(6, 1, () => following(captured(row.appliedSignature, project.signature), appliedSignature =>
      following(captured(row.bindings, project.bindings), bindings =>
        following(vector(row.contributions, contribution => admit(5, 1, () =>
          following(project.component(contribution.component), component =>
            following(captured(contribution.type, project.type), type => copied({
              parameter: contribution.parameter, role: contribution.role, source: contribution.source, component, type,
            }))))), contributions => copied({
          ordinal: row.ordinal, declaration: row.declaration, appliedSignature, bindings,
          conditionalFailure: row.conditionalFailure, contributions,
        })))));
  }

  function candidateList(row: HirCandidateList): SyntaxCopyResult<HirCandidateList, Stop> {
    return admit(2, 1, () => following(vector(row.candidates, candidate), candidates => copied({ id: row.id, candidates })));
  }

  function channel(row: HirExecutionChannel): SyntaxCopyResult<HirExecutionChannel, Stop> {
    return admit(2, 1, () => following(project.type(row.type), type => following(project.component(row.component),
      component => copied({ type, component }))));
  }

  function suspension(row: HirSuspension): SyntaxCopyResult<HirSuspension, Stop> {
    return admit<HirSuspension>(1, 1, () => {
      const kind = row.kind;
      if (kind === "async") return following(captured(row.completion, channel), completion => copied({ kind, completion }));
      return following(captured(row.yielded, channel), yielded => following(captured(row.sent, channel), sent =>
        following(captured(row.completion, channel), completion => copied({ kind, yielded, sent, completion }))));
    });
  }

  function body(row: HirBody, image: SyntaxImage<CheckedPhase>): SyntaxCopyResult<HirBody, Stop> {
    return admit(11, 1, () => following(vector(row.locals, local), locals =>
      following(admit(1, 0, () => optional(suspension)(row.suspension)), channels => following(vector(row.candidateLists, candidateList), candidateLists => copied({
        body: row.body, owner: row.owner, params: row.params, locals,
        root: requirePresent(image.bodyRootOf(row.root) ?? undefined, missingEvidence),
        captures: row.captures, scopes: row.scopes, reachesEnd: row.reachesEnd, suspension: channels,
        candidateLists, nestedBodies: row.nestedBodies,
      })))));
  }

  function obligation(row: ProofObligation): SyntaxCopyResult<ProofObligation, Stop> {
    return admit<ProofObligation>(1, 0, () => {
      if (row.kind !== "write-fit") return copied(row);
      return admit(5, 1, () => following(project.type(row.destinationType), destinationType => copied({
        kind: "write-fit", ordinal: row.ordinal, occurrence: row.occurrence, value: row.value,
        destination: row.destination, destinationType,
      })));
    });
  }

  function diagnosticRoot(row: HirDiagnosticRoot): SyntaxCopyResult<HirDiagnosticRoot, Stop> {
    return admit(3, 1, () => following(vector(row.obligations, obligation), obligations => copied({
      diagnostic: row.diagnostic, owner: row.owner, obligations,
    })));
  }

  function ready<Value>(project: (value: Value) => SyntaxCopyResult<Value, Stop>) {
    return (value: Value) => following(project(value), value => holdSyntaxPayload<Value, null>(value));
  }

  const phase: SyntaxPhaseCopy<CheckedPhase, Stop, null> = {
    ArrayLiteralExpression: ready(aggregate),
    ArrayTypeNode: ready(typeSyntax),
    ArrowFunction: ready(arrow),
    AsExpression: ready(expression<CheckedExpression>(5)),
    AwaitExpression: ready(protocolValue),
    BigIntLiteral: ready(literal),
    BinaryExpression: ready(binary),
    BindingElement: ready(binding),
    BindingPattern: ready(binding),
    CallExpression: ready(applicationValue),
    CallSignatureDeclaration: ready(callable),
    CaseClause: holdSyntaxPayload,
    ClassDeclaration: ready(classDeclaration),
    ClassExpression: ready(classExpression),
    ClassStaticBlockDeclaration: ready(declaration<CheckedStaticBlock>(6)),
    ComputedPropertyName: ready(value => admit(4, 1, () => following(project.core(value.core), core =>
      copied({ core, key: value.key, origins: value.origins, directGlobalSymbol: value.directGlobalSymbol })))),
    ConditionalExpression: ready(expression<CheckedExpression>(5)),
    ConditionalTypeNode: ready(typeSyntax),
    ConstructSignatureDeclaration: ready(callable),
    ConstructorDeclaration: ready(callable),
    ConstructorTypeNode: ready(callableType),
    Decorator: ready(copied),
    DeleteExpression: ready(expression<CheckedExpression>(5)),
    ElementAccessExpression: ready(row => member(row)),
    EnumDeclaration: ready(declaration<CheckedEnum>(7)),
    EnumMember: ready(enumMember),
    ExportAssignment: ready(declaration<CheckedExportAssignment>(5)),
    ExportDeclaration: ready(carrier<CheckedExport>(2)),
    ExportSpecifier: ready(carrier<CheckedExportBinding>(2)),
    ExpressionWithTypeArguments: ready(instantiation),
    ForInOrOfStatement: ready(iteration),
    FunctionDeclaration: ready(callable),
    FunctionExpression: ready(closure),
    FunctionTypeNode: ready(callableType),
    GetAccessorDeclaration: ready(callable),
    HeritageClause: ready(copied),
    Identifier: ready(name),
    ImportAttribute: ready(carrier<CheckedProperty>(3)),
    ImportClause: ready(carrier<CheckedImport>(3)),
    ImportDeclaration: ready(carrier<CheckedImport>(3)),
    ImportEqualsDeclaration: ready(carrier<CheckedImport>(3)),
    ImportSpecifier: ready(carrier<CheckedImport>(3)),
    ImportTypeNode: ready(typeSyntax),
    IndexSignatureDeclaration: ready(callable),
    IndexedAccessTypeNode: ready(typeSyntax),
    InferTypeNode: ready(typeSyntax),
    InterfaceDeclaration: ready(classDeclaration),
    IntersectionTypeNode: ready(typeSyntax),
    JSDocAllType: ready(typeSyntax),
    JSDocNameReference: ready(typeSyntax),
    JSDocNonNullableType: ready(typeSyntax),
    JSDocNullableType: ready(typeSyntax),
    JSDocOptionalType: ready(typeSyntax),
    JSDocSignature: ready(typeSyntax),
    JSDocTypeExpression: ready(typeSyntax),
    JSDocTypeLiteral: ready(typeSyntax),
    JSDocVariadicType: ready(typeSyntax),
    JsxAttributes: ready(expression<CheckedExpression>(5)),
    JsxClosingFragment: ready(expression<CheckedExpression>(5)),
    JsxElement: ready(expression<CheckedExpression>(5)),
    JsxExpression: ready(expression<CheckedExpression>(5)),
    JsxFragment: ready(expression<CheckedExpression>(5)),
    JsxNamespacedName: ready(expression<CheckedExpression>(5)),
    JsxOpeningElement: ready(expression<CheckedExpression>(5)),
    JsxOpeningFragment: ready(expression<CheckedExpression>(5)),
    JsxSelfClosingElement: ready(expression<CheckedExpression>(5)),
    JsxText: ready(expression<CheckedExpression>(5)),
    KeywordExpression: ready(keyword),
    KeywordTypeNode: ready(typeSyntax),
    LiteralTypeNode: ready(typeSyntax),
    MappedTypeNode: ready(typeSyntax),
    MetaProperty: ready(expression<CheckedExpression>(5)),
    MethodDeclaration: ready(callable),
    MethodSignatureDeclaration: ready(callable),
    ModuleDeclaration: ready(declaration<CheckedNamespace>(6)),
    NamedTupleMember: ready(typeSyntax),
    NamespaceExport: ready(declaration<CheckedNamespaceExport>(6)),
    NamespaceExportDeclaration: ready(carrier<CheckedExportBinding>(2)),
    NamespaceImport: ready(carrier<CheckedImport>(3)),
    NewExpression: ready(applicationValue),
    NoSubstitutionTemplateLiteral: ready(literal),
    NonNullExpression: ready(expression<CheckedExpression>(5)),
    NumericLiteral: ready(literal),
    ObjectLiteralExpression: ready(aggregate),
    OmittedExpression: ready(expression<CheckedExpression>(5)),
    OptionalTypeNode: ready(typeSyntax),
    ParameterDeclaration: ready(variable),
    ParenthesizedExpression: ready(expression<CheckedExpression>(5)),
    ParenthesizedTypeNode: ready(typeSyntax),
    PartiallyEmittedExpression: ready(expression<CheckedExpression>(5)),
    PostfixUnaryExpression: ready(unary),
    PrefixUnaryExpression: ready(unary),
    PrivateIdentifier: ready(name),
    PropertyAccessExpression: ready(member),
    PropertyAssignment: ready(carrier<CheckedProperty>(3)),
    PropertyDeclaration: ready(variable),
    PropertySignatureDeclaration: ready(variable),
    QualifiedName: ready(name),
    RegularExpressionLiteral: ready(expression<CheckedExpression>(5)),
    RestTypeNode: ready(typeSyntax),
    SatisfiesExpression: ready(expression<CheckedExpression>(5)),
    SetAccessorDeclaration: ready(callable),
    ShorthandPropertyAssignment: ready(carrier<CheckedProperty>(3)),
    SourceFile: ready(declaration<CheckedModule>(6)),
    SpreadAssignment: ready(copied),
    SpreadElement: ready(protocolValue),
    StringLiteral: ready(literal),
    SyntheticReferenceExpression: ready(expression<CheckedExpression>(5)),
    TaggedTemplateExpression: ready(applicationValue),
    TemplateExpression: ready(expression<CheckedExpression>(5)),
    TemplateLiteralTypeNode: ready(typeSyntax),
    TemplateLiteralTypeSpan: ready(typeSyntax),
    ThisTypeNode: ready(typeSyntax),
    TupleTypeNode: ready(typeSyntax),
    TypeAliasDeclaration: ready(typeAlias),
    TypeAssertion: ready(expression<CheckedExpression>(5)),
    TypeLiteralNode: ready(typeSyntax),
    TypeOfExpression: ready(expression<CheckedExpression>(5)),
    TypeOperatorNode: ready(typeSyntax),
    TypeParameterDeclaration: ready(typeParameter),
    TypePredicateNode: ready(typeSyntax),
    TypeQueryNode: ready(typeSyntax),
    TypeReferenceNode: ready(typeSyntax),
    UnionTypeNode: ready(typeSyntax),
    VariableDeclaration: ready((row: CheckedPhase["VariableDeclaration"]): SyntaxCopyResult<CheckedPhase["VariableDeclaration"], Stop> =>
      "declaration" in row ? variable(row) : patternVariable(row)),
    VariableDeclarationList: ready(bindingList),
    VoidExpression: ready(expression<CheckedExpression>(5)),
    YieldExpression: ready(protocolValue),
  };

  return { phase, admit, vector, body, diagnosticRoot };
}

function checkedContentImage<Stop>(copier: ReturnType<typeof checkedProjector<Stop>>, image: SyntaxImage<CheckedPhase>): CheckedContentImage<Stop> {
  return {
    syntax: image,
    projectModule: source => copier.admit(9, 2, () => {
      const tree = requirePresent(image.sourceFileOf(source.tree) ?? undefined, missingEvidence);
      return following(copier.vector(source.bodies, row => copier.body(row, image)), bodies =>
        following(copier.vector(source.obligations, copier.diagnosticRoot), obligations => copied({
          module: { module: source.module, tree,
            items: source.items, bodies, exports: source.exports, bindings: source.bindings, moduleLinks: source.moduleLinks,
            callableFamilies: source.callableFamilies, checkerDiagnostics: source.checkerDiagnostics, obligations },
          syntax: image,
        })));
    }),
  };
}

export const copyCheckedContent: CopyCheckedContent = <Stop>(
  forest: SyntaxForest<CheckedPhase>, project: CheckedProjection<Stop>,
): SyntaxCopyResult<CheckedContentImage<Stop>, Stop> => {
  let projector: ReturnType<typeof checkedProjector<Stop>> | undefined;
  const syntax = forest.copy<Stop, null>(() => {
    const stop = project.admit(2, 2);
    if (stop !== null) return { kind: "refused", stop };
    projector = checkedProjector(project);
    return copied(projector.phase);
  }, node => project.admit(1, 1) ?? project.syntaxNode(node), null);
  return following(syntax, image => copied(checkedContentImage(requirePresent(projector, missingEvidence), image)));
};

export const projectCheckedContent: ProjectCheckedContent = <Stop, SupplyStop>(
  candidate: Iterable<SyntaxRootSlot<CheckedPhase>> | null, walk: SyntaxWalkAdmission<CheckedPhase, Stop>,
  project: CheckedProjection<Stop>, independent: (candidate: SyntaxImage<CheckedPhase> | null) =>
    SyntaxCopyResult<Iterable<SyntaxRootSlot<CheckedPhase>> | null, Stop | SupplyStop>,
): SyntaxCopyResult<CheckedContentImage<Stop> | null, Stop | SupplyStop> => {
  let forest: ReturnType<typeof createSyntaxForest<CheckedPhase, Stop>> | undefined;
  let projector: ReturnType<typeof checkedProjector<Stop>> | undefined;
  let copy: ReturnType<typeof createSyntaxCopyState<CheckedPhase, Stop, null>> | undefined;
  let settled = 0;
  let built = 0;
  const refuse = (stop: Stop): SyntaxCopyResult<never, Stop> => ({ kind: "refused", stop });
  const append = (roots: Iterable<SyntaxRootSlot<CheckedPhase>>): Stop | null => {
    if (forest === undefined) {
      const setup = project.admit(1, 1);
      if (setup !== null) return setup;
      forest = createSyntaxForest<CheckedPhase, Stop>(walk);
    }
    const walked = forest.append(roots);
    if (walked !== null) return walked;
    if (copy === undefined) {
      const setup = project.admit(2, 2);
      if (setup !== null) return setup;
      projector = checkedProjector(project);
      const originals = forest;
      copy = createSyntaxCopyState<CheckedPhase, Stop, null>(projector.phase,
        node => project.admit(1, 1) ?? (originals.hasStructure(node) ? null : project.syntaxNode(node)), originals);
    }
    for (; settled < forest.nodes.length; settled += 1) {
      const stopped = copy.prepare(requirePresent(forest.nodes[settled], missingEvidence), settled);
      if (stopped !== null) return stopped;
    }
    const order = forest.postorder;
    function* suffix() {
      for (; built < order.length; built += 1) yield requirePresent(order[built], missingEvidence);
    }
    copy.materialize(suffix(), null);
    return null;
  };
  const stopped = candidate === null ? null : append(candidate);
  if (stopped !== null) return refuse(stopped);
  const endOfCandidate = settled;
  const prefix = candidate === null ? null : requirePresent(copy, missingEvidence).imageThrough(endOfCandidate);
  const remaining = independent(prefix);
  if (remaining.kind === "refused") return remaining;
  const stoppedAfterEvidence = remaining.value === null ? null : append(remaining.value);
  if (stoppedAfterEvidence !== null) return refuse(stoppedAfterEvidence);
  if (candidate === null && remaining.value === null) return copied(null);
  if (prefix !== null && settled === endOfCandidate) return copied(checkedContentImage(requirePresent(projector, missingEvidence), prefix));
  if (prefix !== null) {
    const reserve = project.admit(1, 1);
    if (reserve !== null) return refuse(reserve);
  }
  const complete = requirePresent(copy, missingEvidence).imageThrough(settled);
  return copied(checkedContentImage(requirePresent(projector, missingEvidence), complete));
};

export const copyCheckedModule: CopyCheckedModule = (source, forest, project) =>
  following(copyCheckedContent(forest, project), image => image.projectModule(source));
