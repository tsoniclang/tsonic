import type { ReceiverAccess } from "../ir-types/contract.js";
import type { Violation } from "../diag/contract.js";
import type { AccessLocation, CheckRequirement } from "../ir-infer/contract.js";
import { mirInvocationFailureOf } from "./operation-failure.js";
import type { BlockId, NodeId, PlaceId, TyId } from "../ids/contract.js";
import type { BindingPattern } from "../ir-hir/contract.js";
import type { TypedPhase } from "../ir-tir/contract.js";
import type {
  MirBlock, MirBody, MirClosureCapture, MirLocal, MirOperand, MirPlaceBase, MirProjection, MirRule, MirRvalue, MirStatement, MirStepRef, MirVerificationContext, MirViolationSite,
} from "./contract.js";
import { controlAt, densePosition, edgePosition, findSourceNode, isPhysicalFieldSelection, readContinuation } from "./verify-control.js";
import { intrinsicAwaitRouteOf } from "../ir-infer/index.js";
import { admitWork, chargeWork, read, reversePostorder } from "./verify-control.js";
import type { ControlFlow, FallbackRegion, MirArgumentTransfers, SelectedOperandSource, SourceNode, SourceStep, WireTexts, WorkMeter } from "./verify-control.js";
import type { AccessorFlow, PlaceLocation } from "./verify-storage.js";
import { ownershipOfMode } from "./local-ownership.js";
import { selectedOperandLaws } from "./verify-accessors.js";

// The graph laws a lowered body satisfies beyond reference and type validity. Every check is a pass over the
// records of the body; none follows paths. Law numbers are those of the lowering specification's list of ten.
// The decisions a record carries or its node selected say whether an operation is pure, whether it writes, how a
// control point fails, whether an access needs a check and how its receiver is reached; the graph agrees with them
// and selects none of it. Law 3 is enforced for every checked place as the contract states it.
export function verifyLaws(
  body: MirBody, context: MirVerificationContext, nodes: ReadonlyMap<NodeId, SourceNode>, texts: WireTexts,
  places: ReadonlyMap<PlaceId, PlaceLocation>, control: ControlFlow,
  operands: { readonly sources: readonly SelectedOperandSource[]; readonly argumentTransfers: MirArgumentTransfers | null;
    readonly fallbackRegions: ReadonlyMap<NodeId, FallbackRegion> | null;
    readonly retain: (proof: AccessorFlow) => void } | null,
  meter: WorkMeter,
): readonly Violation<MirRule, MirViolationSite>[] {
  const violations: Violation<MirRule, MirViolationSite>[] = [];
  // A site record is built only when a finding is reported.
  const reportBody = (rule: MirRule): void => { violations.push({ rule, site: { kind: "body", body: body.body }, detail: [] }); };
  const reportPlace = (rule: MirRule, place: PlaceId): void => { violations.push({ rule, site: { kind: "place", body: body.body, place }, detail: [] }); };
  const reportAt = (rule: MirRule, block: BlockId, statement: number | null): void => {
    violations.push({ rule, site: { kind: "instruction", body: body.body, block, statement }, detail: [] });
  };

  const signature = densePosition(context.source.signature, context.types.signatures.length)
    ? context.types.signatures[context.source.signature] : undefined;
  if (signature !== undefined && Object.is(signature.id, context.source.signature)) {
    let fixed = 0;
    let omissible = 0;
    let exact = true;
    for (const parameter of signature.parameters) {
      if (parameter === undefined) { exact = false; continue; }
      if (parameter.kind === "rest") continue;
      if (typeof parameter.acceptsOmission !== "boolean") exact = false;
      fixed += 1;
      omissible = parameter.acceptsOmission === true ? omissible + 1 : 0;
    }
    exact &&= body.entries.length !== 0 && body.entries.length === context.requiredEntries.length;
    let previous = fixed + 1;
    for (const [position, entry] of body.entries.entries()) {
      if (!Object.is(entry.provided, context.requiredEntries[position]) || !densePosition(entry.provided, fixed + 1)
        || entry.provided < fixed - omissible || entry.provided >= previous || !densePosition(entry.block, body.blocks.length)
        || entry.provided === fixed && !Object.is(entry.block, 0)) exact = false;
      previous = entry.provided;
    }
    if (!exact) reportBody("entries-exact");
  }

  const sourceOf = (node: { readonly body: string; readonly node: NodeId }): SourceNode | undefined =>
    node.body === context.source.body ? findSourceNode(nodes, node.node) : undefined;
  const named = (reference: MirStepRef, source: SourceNode): SourceStep | undefined => {
    const row = densePosition(reference.protocol, source.steps.length) ? source.steps[reference.protocol] : undefined;
    return row === undefined || !densePosition(reference.step, row.length) ? undefined : row[reference.step];
  };
  const exactIndex = (operand: MirOperand, value: bigint, type: TyId): boolean => {
    const constant = operand.kind === "constant" ? body.constants[operand.constant] : undefined;
    if (constant?.type !== type) return false;
    const payload = constant.value;
    if (payload.kind !== "literal") return false;
    const literal = payload.value;
    if (literal.kind !== "number") return false;
    const number = literal.value;
    return number.numerator === value && number.denominator === 1n && !number.negativeZero;
  };
  type IndexProof = { readonly place: PlaceId; readonly cursor: PlaceId; readonly loop: NodeId;
    readonly type: TyId; seeded: boolean; head: BlockId | null; active: BlockId | null; advance: number };
  let indexed: Map<number, IndexProof> | null = null;

  // Per place: the local whose own cell it is (the local's place or a narrowed view of it), and the nearest checked
  // place at or above it. A parent precedes its views, so one pass in order of position gives both.
  const cellOf = new Int32Array(body.places.length).fill(-1);
  const checkedAbove = new Int32Array(body.places.length).fill(-1);
  for (const [position, place] of body.places.entries()) {
    if (place === undefined || !Object.is(place.id, position)) continue;
    if (place.base.kind === "local") {
      if (densePosition(place.base.local, body.locals.length)) cellOf[position] = place.base.local;
      continue;
    }
    if (place.base.kind === "static" || !densePosition(place.base.place, position)) continue;
    if (place.base.projection.kind === "refined") cellOf[position] = read(cellOf, place.base.place, -1);
    checkedAbove[position] = place.base.kind === "checked" ? position : read(checkedAbove, place.base.place, -1);
    if (place.base.kind === "checked" && place.base.projection.kind === "index") {
      const loop = sourceOf(place.base.tir)?.node;
      if (loop?.kind !== "ForOfStatement" || loop.tsonic.role !== "indexed") continue;
      chargeWork(meter, 2);
      if (meter.exhausted) return violations;
      const operand = place.base.projection.operand;
      const cursor = operand.kind === "place" ? body.places[operand.place] : undefined;
      const local = cursor?.base.kind === "local" ? body.locals[cursor.base.local] : undefined;
      indexed ??= new Map();
      if (cursor === undefined || local?.role.kind !== "temporary" || local.mode !== "local" || local.source !== null
        || local.storage !== loop.tsonic.index.key || indexed.has(local.id)) reportPlace("index-operand-stable", place.id);
      else indexed.set(local.id, { place: place.id, cursor: cursor.id, loop: loop.id, type: local.storage,
        seeded: false, head: null, active: null, advance: -1 });
    }
  }
  const presentOnEntry = (local: MirLocal): boolean => local.role.kind === "parameter" || local.role.kind === "receiver" || local.role.kind === "capture";

  // Every way a local's cell can be written, counted on the local the written place is rooted at: an assignment,
  // a value a terminator delivers, a place handed to a call for writing, an address taken, a capture. `cellWrites`
  // counts only the values written into the local's own cell; `handedOut` marks a local that other code can reach.
  const writes = new Uint32Array(body.locals.length);
  const cellWrites = new Uint32Array(body.locals.length);
  const handedOut = new Uint8Array(body.locals.length);
  if (operands !== null && !admitWork(meter, 3)) return violations;
  const accessor = operands === null ? null
    : selectedOperandLaws(body, context.source.root, operands.sources, operands.argumentTransfers, operands.fallbackRegions !== null, nodes, places, control, texts, meter);
  if (meter.exhausted) return violations;
  const rootOf = (place: PlaceId | null): number | null => {
    if (place === null) return null;
    const location = places.get(place);
    return location === undefined || location.root === null ? null : location.root.id;
  };
  const written = (place: PlaceId | null): void => {
    const root = rootOf(place);
    if (root === null || place === null) return;
    writes[root] = read(writes, root, 0) + 1;
    const own = read(cellOf, place, -1);
    if (own >= 0) cellWrites[own] = read(cellWrites, own, 0) + 1;
  };
  const handed = (place: PlaceId): void => {
    const root = rootOf(place);
    if (root === null) return;
    writes[root] = read(writes, root, 0) + 1;
    handedOut[root] = 1;
  };
  const captured = (captures: readonly MirClosureCapture[]): void => {
    for (const capture of captures) if (capture.capture !== "captured-value") handed(capture.place);
  };
  // The locals that hold the result of a completion test (a step of role `done`), each with the record that wrote it.
  const completions = new Map<number, CompletionResult>();
  const completionWrites = new Uint32Array(body.locals.length);
  const completion = (reference: MirStepRef | null, node: NodeId, source: SourceNode | undefined, destination: PlaceId | null,
    block: BlockId, statement: number | null): void => {
    if (reference === null || source === undefined) return;
    const root = rootOf(destination);
    if (root === null || named(reference, source)?.role !== "done") return;
    completions.set(root, { protocol: reference.protocol, step: reference.step, node, block, statement, branched: false });
    completionWrites[root] = read(completionWrites, root, 0) + 1;
  };
  // How often the own cell of each local is read as an operand; counted while the blocks are read for law 3.
  const cellReads = new Uint32Array(body.locals.length);
  for (const block of body.blocks) {
    if (block === undefined) continue;
    for (const [position, statement] of block.statements.entries()) {
      if (statement.kind === "storage-live") {
        const index = indexed?.get(statement.local);
        if (index !== undefined) {
          chargeWork(meter, 2);
          if (meter.exhausted) return violations;
          const seed = block.statements[position + 1];
          if (index.seeded || seed?.kind !== "assign" || seed.place !== index.cursor || seed.step !== null
            || seed.tir.body !== body.body || seed.tir.node !== index.loop
            || seed.value.kind !== "use" || !exactIndex(seed.value.operand, 0n, index.type))
            reportAt("index-operand-stable", block.id, position);
          else index.seeded = true;
        }
      }
      if (statement.kind === "array-finish") {
        const start = body.blocks[statement.start]?.terminator;
        if (start?.kind === "array-start") written(start.place);
      }
      if (statement.kind !== "assign") continue;
      if (accessor !== null && (!accessor.operator(block, position, statement) || !accessor.definition(statement.place, statement, block))) return violations;
      written(statement.place);
      if (statement.value.kind === "address-of") handed(statement.value.place);
      else if (statement.value.kind === "closure") captured(statement.value.captures);
      completion(statement.step, statement.tir.node, sourceOf(statement.tir), statement.place, block.id, position);
    }
    const terminator = block.terminator;
    switch (terminator.kind) {
      case "call":
        if (accessor !== null && (!accessor.call(block, terminator) || !accessor.definition(terminator.destination, terminator))) return violations;
        written(terminator.destination);
        for (const argument of terminator.arguments) {
          if (argument.kind === "place" && argument.passing !== "byref-readonly" && argument.passing !== "borrow-shared") handed(argument.place);
        }
        if (terminator.callee.kind === "body") captured(terminator.callee.captures);
        completion(terminator.step, terminator.tir.node, sourceOf(terminator.tir), terminator.destination, block.id, null);
        break;
      case "invoke":
        if (accessor !== null && (!accessor.operator(block, null, terminator) || !accessor.definition(terminator.destination, terminator))) return violations;
        written(terminator.destination);
        completion(terminator.step, terminator.tir.node, sourceOf(terminator.tir), terminator.destination, block.id, null);
        break;
      case "class-allocate": case "await": case "yield": case "delegate":
        if (accessor !== null && !accessor.definition(terminator.destination, terminator)) return violations;
        written(terminator.destination);
        if (terminator.kind === "yield" || terminator.kind === "delegate") written(terminator.return.destination);
        break;
      case "indexed-test": {
        chargeWork(meter, 2);
        if (meter.exhausted) return violations;
        const base = body.places[terminator.place]?.base;
        const operand = base?.kind === "checked" && base.projection.kind === "index" ? base.projection.operand : null;
        const index = operand?.kind === "place" ? indexed?.get(read(cellOf, operand.place, -1)) : undefined;
        if (index === undefined || index.place !== terminator.place || index.head !== null)
          reportAt("check-place-exact", block.id, null);
        else {
          index.head = block.id;
          index.active = terminator.next;
        }
        break;
      }
      case "throw": case "return":
        if (accessor !== null && !accessor.exit(block, terminator)) return violations;
        break;
      case "goto": case "switch": case "check": case "unreachable": break;
    }
    if ("unwind" in terminator && terminator.unwind.kind === "handler") written(terminator.unwind.exception);
    else if (terminator.kind === "array-start") {
      if (terminator.extentFailure.kind === "handler") written(terminator.extentFailure.exception);
      if (terminator.allocationFailure.kind === "handler") written(terminator.allocationFailure.exception);
    }
  }

  // The local of a parameter that is not passed by value or moved is the caller's storage (the source referent, with
  // no dereference at its uses): other code reaches it from entry. It counts as handed out and as written by that
  // code, so it is never stable and never an index. A parameter passed by value or moved is a private cell.
  // The receiver is the row of role `this`, one of these rows: its local is found as a parameter's is, by the source
  // local it names.
  // A captured location is the creator's storage in the same way: the local of role `capture` whose retained mode
  // says `captured-location`. A captured value is the body's own cell. A row whose capture is null (the parametric
  // template of a body whose creator saved the closure rule; verifyRows refuses it elsewhere) states no mode: its
  // local counts as handed out and written by other code, and nothing is said of its markers.
  const notOwned = new Uint8Array(body.locals.length);
  for (const local of body.locals) {
    if (local === undefined) continue;
    const ownership = ownershipOfMode(local.mode);
    if (ownership === "body") continue;
    if (ownership === "external") notOwned[local.id] = 1;
    writes[local.id] = read(writes, local.id, 0) + 1;
    cellWrites[local.id] = read(cellWrites, local.id, 0) + 1;
    handedOut[local.id] = 1;
  }

  // Whether a checked place is of the stable kind (the contract's law 3) and the local whose cell it views, and the
  // first checked place of each node.
  const stable = new Uint8Array(body.places.length);
  const privateLocation = new Uint8Array(body.places.length);
  // How the check of a checked place fails, by its decision: 1 unwinds, 2 ends the process, 0 when no decision says.
  const failureOf = new Uint8Array(body.places.length);
  const checkedAt = new Map<number, { readonly base: CheckedBase; readonly place: PlaceId }>();
  for (const [position, place] of body.places.entries()) {
    if (place === undefined) continue;
    if (place.base.kind === "local") {
      if (densePosition(place.base.local, body.locals.length) && handedOut[place.base.local] !== 1) privateLocation[position] = 1;
      continue;
    }
    if (place.base.kind === "static") continue;
    if (densePosition(place.base.place, position) && privateLocation[place.base.place] === 1) {
      const projection = place.base.projection;
      const indexCell = projection.kind === "index" && projection.operand.kind === "place" ? read(cellOf, projection.operand.place, -1) : -1;
      if (projection.kind !== "index" || projection.operand.kind === "constant" || indexCell >= 0 && handedOut[indexCell] !== 1)
        privateLocation[position] = 1;
    }
    if (place.base.kind === "checked" && place.base.projection.kind !== "initialization-field" && Object.is(place.id, position)) {
      if (place.base.tir.body === context.source.body) {
        // One node can carry checks of several kinds (an element that is also narrowed); each kind has one view.
        const key = place.base.tir.node * 6 + viewKind(place.base.projection);
        const first = checkedAt.get(key);
        if (first === undefined) checkedAt.set(key, { base: place.base, place: place.id });
        else if (!sameView(first.base, place.base)) reportPlace("check-place-single", place.id);
      }
      const parent = place.base.projection.kind === "refined" && densePosition(place.base.place, position) ? body.places[place.base.place] : undefined;
      if (parent !== undefined && parent.base.kind === "local" && densePosition(parent.base.local, body.locals.length)) {
        const local = body.locals[parent.base.local];
        const count = read(cellWrites, parent.base.local, 0);
        const selected = count === 2 && local?.role.kind === "temporary" ? sourceOf(place.base.tir)?.node : undefined;
        if (local !== undefined && handedOut[parent.base.local] !== 1 && (presentOnEntry(local) ? count === 0 : count === 1
          || selected?.kind === "BinaryExpression" && selected.tsonic.role === "short-circuit" && selected.tsonic.selection.kind === "coalesce")) {
          stable[position] = 1;
        }
      }
      if (place.base.projection.kind === "index" && densePosition(place.base.place, position)) {
        const receiver = body.places[place.base.place];
        const selected = receiver === undefined ? undefined : context.types.terms[receiver.storage];
        const above = read(checkedAbove, place.base.place, -1);
        const index = place.base.projection.operand;
        const indexCell = index.kind === "place" ? read(cellOf, index.place, -1) : -1;
        const directFixed = selected?.kind === "fixed-array" && receiver?.base.kind === "local"
          && densePosition(receiver.base.local, body.locals.length)
          && (index.kind === "constant" || indexCell >= 0 && handedOut[indexCell] !== 1);
        if ((directFixed || (selected?.kind === "fixed-array" || selected?.kind === "declared" && selected.extent !== null) && privateLocation[position] === 1)
          && (above < 0 || stable[above] === 1)) stable[position] = 1;
      }
    }
    // A narrowed view of a cell exists only as the result of its check.
    if (place.base.projection.kind === "refined" && place.base.kind !== "checked") reportPlace("refined-under-check", place.id);
    // Laws 1 and 4, from the decision of the view. A view is checked exactly where its decision requires a check
    // ("no check is absent because it might be proved", and none is made up); the check fails as the decision says;
    // a receiver reached by reference is a value captured once: a local's own cell, written once and not handed out.
    const source = sourceOf(place.base.tir);
    const projection = place.base.projection;
    if (projection.kind === "field") {
      const member = projection.member;
      const { location, getter, setter } = member.decision;
      if (!isPhysicalFieldSelection(location.kind, getter !== null || setter !== null || member.getter !== null || member.setter !== null, "place")
        || sourceSelectsAccessor(source)) reportPlace("operation-selected", place.id);
    }
    const view = decisionOfView(place.base, source);
    if (view !== null) {
      if ((view.check.kind !== "none") !== (place.base.kind === "checked")) reportPlace("check-place-exact", place.id);
      if (view.check.kind === "required" && Object.is(place.id, position)) failureOf[position] = view.check.failure === "abort" ? 2 : 1;
      if (view.receiver === "by-reference") {
        const cell = read(cellOf, place.base.place, -1);
        const holder = cell >= 0 ? body.locals[cell] : undefined;
        const count = read(cellWrites, cell, 0);
        if (holder === undefined || handedOut[cell] === 1 || (presentOnEntry(holder) ? count !== 0 : count !== 1)) reportPlace("receiver-stable", place.id);
      }
    }
    // Law 4: an index, once evaluated, cannot be changed by a later write. It is a constant, or a local whose cell
    // is written once (an entry-present local that the body never writes counts as written once, at entry).
    if (place.base.projection.kind === "index" && place.base.projection.operand.kind === "place"
      && !(source?.node.kind === "ForOfStatement" && source.node.tsonic.role === "indexed")) {
      const operand = densePosition(place.base.projection.operand.place, body.places.length) ? body.places[place.base.projection.operand.place] : undefined;
      if (operand !== undefined && operand.base.kind === "local") {
        const local = densePosition(operand.base.local, body.locals.length) ? body.locals[operand.base.local] : undefined;
        const count = read(writes, operand.base.local, 0);
        if (!(local !== undefined && presentOnEntry(local) ? count === 0 : count === 1)) reportPlace("index-operand-stable", place.id);
      } else if (operand !== undefined) reportPlace("index-operand-stable", place.id);
    }
  }

  // Law 3: a checked place is used only where its check is known to have succeeded. Availability is read forwards
  // as the contract states it, and the contract states the cost. Each block and record is visited once; a use is
  // one test of a stamp; within a chain of blocks a set is ended by advancing a counter.
  const incoming = new Uint32Array(control.length);
  const regions = operands?.fallbackRegions ?? null;
  const within = (current: FallbackRegion | null, required: FallbackRegion | null): boolean => {
    if (required === null) return true;
    while (current !== required && current !== null) {
      if (!admitWork(meter, 1)) return false;
      current = current.outer;
    }
    return current === required;
  };
  const edge = (target: number): void => { incoming[target] = read(incoming, target, 0) + 1; };
  for (const entry of control.entries) {
    edge(entry);
    if (regions !== null) {
      if (!admitWork(meter, 2)) return violations;
      const block = control.blockAt(entry);
      if (block !== undefined && regions.has(block.tir.node)) reportAt("operation-selected", block.id, null);
    }
  }
  if (regions !== null && !control.qualified && incoming[0] === 0) {
    if (!admitWork(meter, 2)) return violations;
    const first = control.blockAt(0);
    if (first !== undefined && regions.has(first.tir.node)) reportAt("operation-selected", first.id, null);
  }
  for (let position = 0; position < control.length; position += 1) {
    if (control.blockAt(position) !== undefined) for (const out of control.edgesAt(position)) edge(edgePosition(out));
  }
  let fixedIncoming = incoming;
  if (indexed !== null && control.qualified) {
    chargeWork(meter, 1 + body.blocks.length);
    if (meter.exhausted) return violations;
    fixedIncoming = new Uint32Array(body.blocks.length);
    for (const { block } of body.entries) {
      if (densePosition(block, fixedIncoming.length)) fixedIncoming[block] = read(fixedIncoming, block, 0) + 1;
    }
    for (const edges of control.fixed) {
      if (edges === undefined) continue;
      for (const edge of edges) {
        chargeWork(meter, 1);
        if (meter.exhausted) return violations;
        if (densePosition(edge.target, fixedIncoming.length)) fixedIncoming[edge.target] = read(fixedIncoming, edge.target, 0) + 1;
      }
    }
  }
  if (indexed !== null) for (const [local, index] of indexed) {
    chargeWork(meter, 8);
    if (meter.exhausted) return violations;
    const loop = findSourceNode(nodes, index.loop)?.node;
    if (loop?.kind !== "ForOfStatement" || loop.tsonic.role !== "indexed" || loop.initializer.kind !== "VariableDeclarationList"
      || index.head === null || index.active === null || !index.seeded || writes[local] !== 2 || cellWrites[local] !== 2
      || handedOut[local] === 1) { reportPlace("index-operand-stable", index.place); continue; }
    const declaration = loop.initializer.declarations.nodes[0];
    const next = body.blocks[index.active];
    const lexical = loop.initializer.flags.includes("Let") || loop.initializer.flags.includes("Const");
    const selected = loop.tsonic.conversion;
    let prefix: number | null = null;
    let advance: MirStatement | undefined;
    if (next !== undefined && declaration !== undefined && "role" in declaration.tsonic) {
      if (declaration.name.kind === "ArrayBindingPattern" && selected.kind === "identity") {
        const result = tupleIterationPrefix(body, next, declaration.name, index.place, lexical, meter);
        if (result !== null) { prefix = result.position; advance = result.advance; }
      }
      if (meter.exhausted) return violations;
    } else {
      const target = declaration?.tsonic;
      const expected = target !== undefined && "declaration" in target && target.declaration.kind === "local" ? target.declaration.local : null;
      const bindingLive = lexical ? next?.statements[0] : undefined;
      const binding = next?.statements[lexical ? 1 : 0];
      const destination = binding?.kind === "assign" ? body.places[binding.place] : undefined;
      const owner = destination?.base.kind === "local" ? body.locals[destination.base.local] : undefined;
      const element = binding?.kind !== "assign" ? null
        : binding.value.kind === "use" && selected.kind === "identity" ? binding.value.operand
        : binding.value.kind === "convert" && selected.kind !== "deferred" && selected.kind !== "identity"
          && texts.operation(binding.value.operation) === texts.operation(selected.operation) ? binding.value.operand : null;
      if (expected !== null && owner?.source?.body === expected.body && owner.source.local === expected.local
        && (!lexical || bindingLive?.kind === "storage-live" && bindingLive.local === owner.id)
        && binding?.kind === "assign" && binding.step === null && binding.tir.body === body.body && binding.tir.node === loop.id
        && element?.kind === "place" && element.place === index.place) {
        prefix = lexical ? 2 : 1;
        advance = next?.statements[prefix];
      }
    }
    if (fixedIncoming[index.active] !== 1 || prefix === null
      || advance?.kind !== "assign" || advance.step !== null || advance.tir.body !== body.body || advance.tir.node !== loop.id
      || advance.place !== index.cursor || advance.value.kind !== "binary" || advance.value.left.kind !== "place"
      || advance.value.left.place !== index.cursor || !exactIndex(advance.value.right, 1n, index.type)
      || texts.operation(advance.value.operation) !== texts.operation(loop.tsonic.advance))
      reportAt("check-place-exact", index.head, null);
    else index.advance = prefix;
  }
  /** The block a terminator continues to, or -1. */
  const continues = (block: MirBlock, position: number): number => {
    switch (block.terminator.kind) {
      case "goto": case "check": case "indexed-test": case "call": case "invoke": case "array-start": case "class-allocate": case "await": case "yield": case "delegate":
      case "cleanup-enter": case "cleanup-discard": case "cleanup-resume":
        return readContinuation(control, position);
      case "switch": case "throw": case "return": case "unreachable": case "unwind-propagate": return -1;
    }
  };
  /** That block when it has no other incoming edge and is not an entry: it is read as part of the same chain. */
  const continuation = (block: MirBlock, position: number): number => {
    const target = continues(block, position);
    return densePosition(target, incoming.length) && incoming[target] === 1 ? target : -1;
  };
  const inherits = new Uint8Array(control.length);
  for (let position = 0; position < control.length; position += 1) {
    const block = control.blockAt(position);
    if (block === undefined) continue;
    const next = continuation(block, position);
    if (next >= 0) inherits[next] = 1;
  }

  // A mutable place is available when its stamp is the current mutable count. The stable places available now are
  // `log[0 .. visible)`: a prefix of a list that is only appended to, each place stamped with the list's count and
  // with its position. A count whose stamps were overwritten is superseded: its list is copied before it is read again.
  let clock = 2;
  let mutableNow = 1;
  let stableNow = 2;
  let log: PlaceId[] = [];
  let visible = 0;
  const stamp = new Uint32Array(body.places.length);
  const slot = new Uint32Array(body.places.length);
  const mutableLocals = new Uint32Array(body.locals.length);
  const stableLocals = new Uint32Array(body.locals.length);
  const superseded = new Set<number>();
  const charge = (units: number): void => { chargeWork(meter, units); };
  const endMutable = (): void => { clock += 1; mutableNow = clock; };
  const endStable = (): void => { clock += 1; stableNow = clock; log = []; visible = 0; };
  const available = (checked: number): boolean => stable[checked] === 1
    ? stamp[checked] === stableNow && read(slot, checked, 0) < visible
    : stamp[checked] === mutableNow;
  const use = (place: PlaceId, block: BlockId, statement: number | null): void => {
    const checked = read(checkedAbove, place, -1);
    if (checked >= 0 && !available(checked)) reportAt("checked-place-available", block, statement);
  };
  const useOperand = (operand: MirOperand | null, block: BlockId, statement: number | null): void => {
    if (operand === null || operand.kind !== "place") return;
    const own = read(cellOf, operand.place, -1);
    if (own >= 0) cellReads[own] = read(cellReads, own, 0) + 1;
    use(operand.place, block, statement);
  };
  const useValue = (value: MirRvalue, block: BlockId, statement: number): void => {
    switch (value.kind) {
      case "use": case "unary": case "convert": useOperand(value.operand, block, statement); break;
      case "binary": useOperand(value.left, block, statement); useOperand(value.right, block, statement); break;
      case "aggregate": {
        const aggregate = value.aggregate;
        switch (aggregate.kind) {
          case "object": case "record": for (const field of aggregate.fields) useOperand(field.value, block, statement); break;
          case "array": case "tuple": case "fixed-array": for (const element of aggregate.elements) useOperand(element, block, statement); break;
        }
        break;
      }
      case "address-of": use(value.place, block, statement); break;
      case "closure": for (const capture of value.captures) use(capture.place, block, statement); break;
    }
  };
  const touched = (local: number): void => {
    if (mutableLocals[local] === mutableNow) endMutable();
    if (stableLocals[local] === stableNow) endStable();
  };
  const stored = (place: PlaceId | null): void => {
    if (place === null) return;
    const own = read(cellOf, place, -1);
    if (own >= 0) touched(own);
    if (own < 0 || handedOut[own] === 1) endMutable();
  };
  /** A terminator delivers a value into `place`: never a checked place or a place under one. */
  const delivered = (place: PlaceId | null, block: BlockId): void => {
    if (place !== null && read(checkedAbove, place, -1) >= 0) reportAt("checked-place-destination", block, null);
    stored(place);
  };
  /** Stamps, for a mutable place, the local it is rooted at and each local that indexes it. */
  // Index chains share their prefixes (placeLocations), so the chain nodes walked are remembered with the mutable count
  // they were walked in. A node walked in the current count ends the walk: it and every node after it are stamped
  // already. A node walked in an earlier count is walked again, and that repeat is charged before it is done.
  const walked = new Map<NonNullable<PlaceLocation["indices"]>, number>();
  const stableWalked = new Map<NonNullable<PlaceLocation["indices"]>, number>();
  const remember = (local: number, count: number, stableSpan: boolean): void => {
    const dependencies = stableSpan ? stableLocals : mutableLocals;
    const before = read(dependencies, local, 0);
    if (stableSpan && before !== 0 && before !== count) superseded.add(before);
    dependencies[local] = count;
  };
  const depend = (checked: PlaceId, stableSpan: boolean): boolean => {
    const location = places.get(checked);
    if (location === undefined) return true;
    const count = stableSpan ? stableNow : mutableNow;
    const seen = stableSpan ? stableWalked : walked;
    if (location.root !== null) remember(location.root.id, count, stableSpan);
    for (let index = location.indices; index !== null; index = index.parent) {
      const at = seen.get(index);
      if (at === count) return true;
      if (at !== undefined) {
        charge(1);
        if (meter.exhausted) return false;
      }
      seen.set(index, count);
      const root = rootOf(index.place);
      if (root !== null) remember(root, count, stableSpan);
    }
    return true;
  };
  // Each charged helper answers whether it completed. A false answer is the account's refusal: the caller stops
  // before anything after the call (a copy, a stamp, an append, a snapshot, a hand-over) and answers false itself.
  /** Makes a stable place available: appended to the list when this view ends it, otherwise to a copy of the view. */
  const hold = (checked: PlaceId): boolean => {
    if (stamp[checked] === stableNow) {
      if (read(slot, checked, 0) < visible) return true;
      if (!copyView()) return false;
    } else if (log.length !== visible && !copyView()) return false;
    return append(checked);
  };
  /** Appends a stable place to the list this view ends. Not charged: the copy or meet that makes such a list is. */
  const append = (checked: PlaceId): boolean => {
    if (!depend(checked, true)) return false;
    const old = read(stamp, checked, 0);
    if (old !== 0) superseded.add(old);
    stamp[checked] = stableNow;
    slot[checked] = log.length;
    log.push(checked);
    visible = log.length;
    return true;
  };
  /** Copies the view into a fresh list that it ends. False: the account refused the copy, and nothing was copied. */
  const copyView = (): boolean => {
    const facts = log;
    const count = visible;
    endStable();
    charge(count);
    if (meter.exhausted) return false;
    let remaining = count;
    for (const fact of facts) {
      if (remaining === 0) break;
      remaining -= 1;
      if (!append(fact)) return false;
    }
    return true;
  };
  const begin = (checked: PlaceId): boolean => {
    const place = densePosition(checked, body.places.length) ? body.places[checked] : undefined;
    if (place === undefined || place.base.kind !== "checked" || !Object.is(place.id, checked)) return true;
    const above = read(checkedAbove, place.base.place, -1);
    if (above >= 0 && !available(above)) return true;
    if (stable[checked] === 1) return hold(checked);
    if (!depend(checked, false)) return false;
    stamp[checked] = mutableNow;
    return true;
  };
  // What an edge hands to a block that is not continued into, and the sets handed to each block not yet read.
  const nothing: StableSet = { log: [], visible: 0, count: 0 };
  let lastSet: StableSet = nothing;
  const snapshot = (): StableSet => {
    if (visible === 0) return nothing;
    if (lastSet.log !== log || lastSet.visible !== visible || lastSet.count !== stableNow) lastSet = { log, visible, count: stableNow };
    return lastSet;
  };
  const arriving: (StableSet[] | undefined)[] = [];
  const give = (target: number, facts: StableSet): void => {
    if (!densePosition(target, incoming.length)) return;
    const sets = arriving[target];
    if (sets === undefined) arriving[target] = [facts]; else sets.push(facts);
  };
  /** What a failure or suspension-return edge carries: nothing, if the value it delivers is written into a local a stable place depends on. */
  const carried = (now: StableSet, place: PlaceId | null, block: BlockId): StableSet => {
    if (place === null) return now;
    if (read(checkedAbove, place, -1) >= 0) reportAt("checked-place-destination", block, null);
    const root = rootOf(place);
    return root !== null && stableLocals[root] === stableNow ? nothing : now;
  };
  const visited = new Uint8Array(control.length);
  const arrivals = new Uint32Array(body.places.length);
  const arrivedAt = new Uint32Array(body.places.length);
  let merges = 0;
  /** Starts a block that is not continued into: no mutable place, and the stable places every incoming edge brings. */
  const enter = (head: number): boolean => {
    endMutable();
    const sets = arriving[head];
    arriving[head] = undefined;
    const first = sets === undefined ? undefined : sets[0];
    // An entry, and an edge whose source is not read yet, hand over no set: the count of sets falls short of the
    // count of incoming edges and nothing is kept.
    if (sets === undefined || first === undefined || sets.length !== incoming[head]) { endStable(); return true; }
    charge(sets.length);
    if (meter.exhausted) return false;
    let one = true;
    let shortest = first.visible;
    for (const set of sets) {
      if (set.log !== first.log || set.count !== first.count) one = false;
      if (set.visible < shortest) shortest = set.visible;
    }
    if (shortest === 0) { endStable(); return true; }
    if (one) {
      // Prefixes of one list: the shortest is what all of them bring.
      stableNow = first.count;
      log = first.log;
      visible = shortest;
      return !superseded.has(first.count) || copyView();
    }
    merges += 1;
    for (const set of sets) {
      charge(set.visible);
      if (meter.exhausted) return false;
      let remaining = set.visible;
      for (const fact of set.log) {
        if (remaining === 0) break;
        remaining -= 1;
        if (arrivedAt[fact] !== merges) { arrivedAt[fact] = merges; arrivals[fact] = 0; }
        arrivals[fact] = read(arrivals, fact, 0) + 1;
      }
    }
    endStable();
    let remaining = first.visible;
    for (const fact of first.log) {
      if (remaining === 0) break;
      remaining -= 1;
      if (arrivals[fact] === sets.length && !append(fact)) return false;
    }
    return true;
  };
  const chain = (head: number): boolean => {
    if (!enter(head)) return false;
    for (let position = head; position >= 0 && visited[position] !== 1;) {
      visited[position] = 1;
      const block = control.blockAt(position);
      if (block === undefined) return true;
      const edges = control.edgesAt(position);
      if (regions !== null && !admitWork(meter, 1)) return false;
      const scope = regions?.get(block.tir.node) ?? null;
      for (const [index, statement] of block.statements.entries()) {
        if (regions !== null) {
          if (!admitWork(meter, 1)) return false;
          if (!within(scope, regions.get(statement.tir.node) ?? null)) {
            if (meter.exhausted) return false;
            reportAt("operation-selected", block.id, index);
          }
        }
        if (statement.kind === "assign") {
          useValue(statement.value, block.id, index);
          use(statement.place, block.id, index);
          stored(statement.place);
        } else if (statement.kind === "array-element") useOperand(statement.operand, block.id, index);
        else if (statement.kind === "array-finish") {
          const start = body.blocks[statement.start]?.terminator;
          if (start?.kind === "array-start") stored(start.place);
        } else if (statement.kind !== "array-range" && densePosition(statement.local, body.locals.length)) touched(statement.local);
      }
      const terminator = block.terminator;
      if (regions !== null) {
        if (!admitWork(meter, 1)) return false;
        if (!within(scope, regions.get(terminator.tir.node) ?? null)) {
          if (meter.exhausted) return false;
          reportAt("operation-selected", block.id, null);
        }
        for (const out of edges) {
          if (!admitWork(meter, 2)) return false;
          const target = control.blockAt(edgePosition(out));
          const required = target === undefined ? null : regions.get(target.tir.node) ?? null;
          if (required === null || within(scope, required)) continue;
          if (!admitWork(meter, 10)) return false;
          const selection = required.selection;
          const from = sourceOf(terminator.tir)?.node;
          const arm = terminator.kind === "switch" && terminator.targets.length === 1 ? terminator.targets[0] : undefined;
          const constant = arm === undefined ? undefined : body.constants[arm.constant];
          const left = selection.left.tsonic;
          if (required.outer !== scope || terminator.kind !== "switch" || terminator.step !== null
            || from !== selection && from !== selection.left || out.kind !== "normal" || arm?.target !== out.target
            || terminator.otherwise === arm.target || left === null || !("convertedType" in left) || constant?.type !== left.convertedType
            || constant.value.kind !== "literal" || constant.value.value.kind !== "absence")
            reportAt("operation-selected", block.id, null);
          else if (accessor !== null && !accessor.coalescingView(block, selection,
            checkedAt.get(selection.id * 6 + viewKind({ kind: "refined" }))?.place ?? null)) return false;
        }
      }
      switch (terminator.kind) {
        case "goto": case "unreachable": break;
        case "switch": {
          useOperand(terminator.operand, block.id, null);
          const node = sourceOf(terminator.tir)?.node;
          let availableOnPresent: PlaceId | null = null;
          if (node?.kind === "BindingElement" && node.tsonic.role === "field-binding" && node.tsonic.present !== null) {
            chargeWork(meter, 12);
            if (meter.exhausted) return false;
            const binding = node.tsonic;
            const view = checkedAt.get(node.id * 6 + viewKind({ kind: "refined" }));
            const only = terminator.targets.length === 1 ? terminator.targets[0] : undefined;
            const constant = only === undefined ? undefined : body.constants[only.constant];
            const copy = block.statements.at(-1);
            const field = copy?.kind === "assign" && copy.value.kind === "use" && copy.value.operand.kind === "place"
              ? body.places[copy.value.operand.place] : undefined;
            const absent = only === undefined ? undefined : body.blocks[only.target]?.terminator;
            const present = body.blocks[terminator.otherwise];
            const store = present?.statements[0];
            const continuation = absent?.kind === "call" ? body.blocks[absent.next]?.terminator : undefined;
            const absentEdge = edges[0];
            const presentEdge = edges[1];
            const target = store?.kind === "assign" ? body.places[store.place]?.base : undefined;
            const local = target?.kind === "local" ? body.locals[target.local]?.source : null;
            const destination = binding.declaration.kind === "local" ? local?.body === binding.declaration.local.body
              && local.local === binding.declaration.local.local : target?.kind === "static" && target.definition === binding.declaration.definition;
            if (view === undefined || stable[view.place] !== 1 || terminator.operand.kind !== "place"
              || terminator.operand.place !== view.base.place || terminator.step !== null
              || only === undefined || only.target === terminator.otherwise || constant?.type !== binding.field.decision.read
              || constant.value.kind !== "literal" || constant.value.value.kind !== "absence"
              || edges.length !== 2 || absentEdge === undefined || presentEdge === undefined
              || incoming[edgePosition(absentEdge)] !== 1 || incoming[edgePosition(presentEdge)] !== 1
              || copy?.kind !== "assign" || copy.place !== view.base.place || copy.tir.body !== body.body || copy.tir.node !== node.id
              || field?.base.kind !== "place" || field.base.projection.kind !== "field"
              || field.base.tir.body !== body.body || field.base.tir.node !== node.id
              || field.base.projection.member.decision.primary !== binding.field.decision.primary
              || !destination || store?.kind !== "assign" || store.tir.body !== body.body || store.tir.node !== node.id
              || store.value.kind !== "use" || store.value.operand.kind !== "place" || store.value.operand.place !== view.place
              || present?.statements.length !== 1 || present.terminator.kind !== "goto"
              || continuation?.kind !== "goto" || continuation.target !== present.terminator.target
              || absent?.kind !== "call" || absent.tir.body !== body.body || absent.tir.node !== node.id || absent.callee.kind !== "body"
              || absent.callee.instance.body !== binding.initializer || absent.destination !== store.place
              || absent.receiver !== null || absent.arguments.length !== 0 || absent.step !== null) {
              reportAt("check-place-exact", block.id, null);
            } else availableOnPresent = view.place;
          } else if (node?.kind === "BinaryExpression" && node.tsonic.role === "short-circuit"
            && node.tsonic.selection.kind === "coalesce") {
            const view = checkedAt.get(node.id * 6 + viewKind({ kind: "refined" }));
            if (view !== undefined) {
              if (!admitWork(meter, 12)) return false;
              const left = node.left.tsonic;
              const only = terminator.targets.length === 1 ? terminator.targets[0] : undefined;
              const constant = only === undefined ? undefined : body.constants[only.constant];
              const presentEdge = edges[1];
              if (stable[view.place] !== 1 || terminator.operand.kind !== "place" || terminator.operand.place !== view.base.place
                || terminator.step !== null || only === undefined || only.target === terminator.otherwise
                || left === null || !("convertedType" in left) || constant?.type !== left.convertedType || constant.value.kind !== "literal"
                || constant.value.value.kind !== "absence" || edges.length !== 2 || presentEdge === undefined
                || incoming[edgePosition(presentEdge)] !== 1)
                reportAt("check-place-exact", block.id, null);
              else {
                if (accessor === null) reportAt("operation-selected", block.id, null);
                availableOnPresent = view.place;
              }
            }
          }
          for (const [index, edge] of edges.entries()) {
            if (availableOnPresent !== null && index === 1 && !begin(availableOnPresent)) return false;
            give(edgePosition(edge), snapshot());
          }
          break;
        }
        case "return": useOperand(terminator.value, block.id, null); break;
        case "throw": useOperand(terminator.operand, block.id, null); break;
        case "check": case "indexed-test": {
          // The check reads the parent of its place and the index; the place itself is what it makes available.
          const place = densePosition(terminator.place, body.places.length) ? body.places[terminator.place] : undefined;
          if (place === undefined || place.base.kind !== "checked") { use(terminator.place, block.id, null); break; }
          use(place.base.place, block.id, null);
          if (place.base.projection.kind === "index") useOperand(place.base.projection.operand, block.id, null);
          break;
        }
        case "call":
          if (terminator.callee.kind === "indirect") useOperand(terminator.callee.operand, block.id, null);
          else if (terminator.callee.kind === "body") for (const capture of terminator.callee.captures) use(capture.place, block.id, null);
          useOperand(terminator.receiver, block.id, null);
          for (const argument of terminator.arguments) {
            if (argument.kind === "value") useOperand(argument.operand, block.id, null);
            else if (argument.kind === "place") use(argument.place, block.id, null);
          }
          break;
        case "invoke":
          for (const operand of terminator.operands) useOperand(operand, block.id, null);
          break;
        case "array-start":
          useOperand(terminator.range, block.id, null);
          stored(terminator.place);
          break;
        case "await": case "yield":
          useOperand(terminator.operand, block.id, null);
          break;
        case "delegate":
          useOperand(terminator.iterator, block.id, null);
          break;
      }
      // The failure edge and the return edge of a suspension leave before the effect; the place of a failing
      // check is not available on its failure edge.
      if (terminator.kind === "array-start") {
        for (const failure of edges) if (failure.kind === "unwind" || failure.kind === "carry")
          give(edgePosition(failure), carried(snapshot(), failure.destination, block.id));
      } else {
        const failure = edges.at(-1);
        if (failure?.kind === "unwind" || failure?.kind === "carry") give(edgePosition(failure), carried(snapshot(), failure.destination, block.id));
      }
      const completed = edges[1];
      if (completed?.kind === "suspension-return") give(edgePosition(completed), carried(snapshot(), completed.destination, block.id));
      if (terminator.kind === "indexed-test" && completed?.kind === "normal") give(edgePosition(completed), snapshot());
      switch (terminator.kind) {
        case "invoke": {
          // An invocation that only reads ends nothing; one that writes existing storage ends mutable availability.
          const execution = terminator.operation.decision.execution;
          if (execution.kind === "invocation" && execution.writesStorage) endMutable();
          delivered(terminator.destination, block.id);
          break;
        }
        case "call": case "await": case "yield": case "delegate":
          endMutable();
          delivered(terminator.destination, block.id);
          break;
        case "check": case "indexed-test":
          // A refused copy stops the chain here: nothing is handed to the next block.
          if (!begin(terminator.place)) return false;
          break;
        case "goto": case "switch": case "throw": case "return": case "unreachable": break;
      }
      const target = continues(block, position);
      const next = densePosition(target, incoming.length) && incoming[target] === 1 ? target : -1;
      if (next < 0 && target >= 0) give(target, snapshot());
      position = next;
    }
    return true;
  };
  // Blocks are read in reverse postorder of the control edges, from the entries and then from every block not
  // reached, so that the sources of a block's forward edges are read before it. A chain is read from its head.
  const roots: number[] = [];
  for (const entry of control.entries) roots.push(entry);
  for (let position = 0; position < control.length; position += 1) roots.push(position);
  for (const ordered of reversePostorder(control, roots)) {
    if (inherits[ordered.position] !== 1 && visited[ordered.position] !== 1 && !chain(ordered.position)) return violations;
  }
  // Blocks left over form a closed ring that nothing enters; each is read once all the same.
  for (let position = 0; position < control.length; position += 1) {
    const block = control.blockAt(position);
    if (block !== undefined && visited[position] !== 1 && !chain(position)) return violations;
  }

  // Law 6: a protocol step names its step. A record that names a step executes that step's callee or operation, and
  // a record that executes the callee or operation of a step of its node's protocols names it. A record that names
  // a step and carries no selection of its own (a call of an internal body, an assignment without an operation) is
  // held to the step's form only.
  const step = (reference: MirStepRef | null, source: SourceNode | undefined, callee: string | null, operation: string | null,
    destination: PlaceId | null, block: BlockId, statement: number | null): void => {
    if (source === undefined) return;
    if (reference === null) {
      if (callee === null && operation === null) return;
      for (const row of source.steps) for (const candidate of row) {
        if (callee !== null ? candidate.callee === callee : candidate.callee === null && candidate.operation === operation) {
          reportAt("protocol-step-exact", block, statement);
          return;
        }
      }
      return;
    }
    const selected = named(reference, source);
    if (selected === undefined || (callee !== null ? selected.callee !== callee
      : selected.callee !== null || operation !== null && selected.operation !== operation)) reportAt("protocol-step-exact", block, statement);
    if (selected === undefined || selected.role !== "done") return;
    // The result of a completion test goes into a local's own place that nothing else writes: the completion
    // branch is found by that local.
    const place = destination !== null && densePosition(destination, body.places.length) ? body.places[destination] : undefined;
    const own = place !== undefined && place.base.kind === "local" && densePosition(place.base.local, writes.length) ? place.base.local : -1;
    if (own < 0 || writes[own] !== completionWrites[own]) reportAt("protocol-step-exact", block, statement);
  };
  /** The completion test whose result an operand reads, if it reads one. */
  const completionOf = (operand: MirOperand): CompletionResult | undefined =>
    operand.kind === "place" ? completions.get(read(cellOf, operand.place, -1)) : undefined;

  const effects = new Set<string>();
  for (const [blockPosition, block] of body.blocks.entries()) {
    if (block === undefined) continue;
    for (const [position, statement] of block.statements.entries()) {
      if (statement.kind === "assign") {
        const source = sourceOf(statement.tir);
        const value = statement.value;
        if ((value.kind === "binary" || value.kind === "convert") && source?.node.kind === "ForOfStatement" && source.node.tsonic.role === "indexed") {
          chargeWork(meter, 1);
          if (meter.exhausted) return violations;
          const operand = value.kind === "binary" ? value.left : value.operand;
          const base = value.kind === "convert" && operand.kind === "place" ? body.places[operand.place]?.base : null;
          const cursor = base?.kind === "checked" && base.projection.kind === "index" ? base.projection.operand : operand;
          const index = cursor.kind === "place" ? indexed?.get(read(cellOf, cursor.place, -1)) : undefined;
          if (index?.loop !== source.node.id || index.active !== block.id || index.advance < 0
            || position !== index.advance - (value.kind === "convert" ? 1 : 0))
            reportAt("check-place-exact", block.id, position);
        }
        // Law 2: a statement executes only an operation whose decision says it is pure.
        // An aggregate executes the construction its node selected.
        if ((value.kind === "unary" || value.kind === "binary" || value.kind === "convert") && (value.operation.decision.execution.kind !== "pure"
          || value.kind === "convert" && mirInvocationFailureOf(value.operation) !== null)
          || value.kind === "aggregate" && source !== undefined && !pureConstruction(source)) reportAt("statement-pure", block.id, position);
        if (source === undefined || statement.step === null && source.steps.length === 0) continue;
        step(statement.step, source, null, value.kind === "unary" || value.kind === "binary" || value.kind === "convert"
          ? texts.operation(value.operation) : null, statement.place, block.id, position);
        continue;
      }
      if (statement.kind !== "storage-live" && statement.kind !== "storage-dead") continue;
      // Law 8: a marker is about a slot the body owns. Storage the body does not own carries none, begin or end.
      if (read(notOwned, statement.local, 0) === 1) {
        reportAt("storage-marker-exact", block.id, position);
        continue;
      }
      if (statement.kind === "storage-dead") continue;
      // Law 8: a local that is present on entry carries no begin marker.
      const local = densePosition(statement.local, body.locals.length) ? body.locals[statement.local] : undefined;
      if (local !== undefined && (local.role.kind === "parameter" || local.role.kind === "receiver" || local.role.kind === "capture"))
        reportAt("storage-marker-exact", block.id, position);
    }
    const terminator = block.terminator;
    const source = sourceOf(terminator.tir);
    // Law 1: a check is a control point whose failure goes to a handler, out of the body, or ends the process. The
    // terminators that run code of their own can only unwind.
    switch (terminator.kind) {
      case "check": {
        if (terminator.unwind.kind === "none") reportAt("failure-kind-exact", block.id, null);
        const place = densePosition(terminator.place, body.places.length) ? body.places[terminator.place] : undefined;
        if (place === undefined || place.base.kind !== "checked" || place.base.tir.body !== terminator.tir.body
          || !Object.is(place.base.tir.node, terminator.tir.node)) reportAt("check-place-exact", block.id, null);
        if (source?.node.kind === "ForOfStatement" && source.node.tsonic.role === "indexed") reportAt("check-place-exact", block.id, null);
        // The check fails as its decision says: it unwinds, or it ends the process.
        const failure = read(failureOf, terminator.place, 0);
        if (failure === 1 && terminator.unwind.kind === "abort" || failure === 2 && terminator.unwind.kind !== "abort") reportAt("failure-kind-exact", block.id, null);
        break;
      }
      case "indexed-test": {
        const place = densePosition(terminator.place, body.places.length) ? body.places[terminator.place] : undefined;
        const loop = source?.node;
        if (loop?.kind !== "ForOfStatement" || loop.tsonic.role !== "indexed" || terminator.next === terminator.done
          || place?.base.kind !== "checked" || place.base.projection.kind !== "index"
          || place.base.tir.body !== terminator.tir.body || place.base.tir.node !== terminator.tir.node)
          reportAt("check-place-exact", block.id, null);
        break;
      }
      case "call": case "await": case "yield": case "delegate": case "throw": case "unwind-propagate":
        if (terminator.unwind.kind !== "handler" && terminator.unwind.kind !== "escape" && terminator.unwind.kind !== "carry")
          reportAt("failure-kind-exact", block.id, null);
        break;
      case "invoke": {
        // Laws 1 and 2: a control point executes an operation whose decision says it is an invocation, and fails as
        // that decision says: not at all, by unwinding, or by ending the process.
        const failure = mirInvocationFailureOf(terminator.operation);
        if (failure === null) reportAt("statement-pure", block.id, null);
        else if (failure === "none" ? terminator.unwind.kind !== "none" : failure === "abort" ? terminator.unwind.kind !== "abort"
          : terminator.unwind.kind !== "handler" && terminator.unwind.kind !== "escape" && terminator.unwind.kind !== "carry")
          reportAt("failure-kind-exact", block.id, null);
        break;
      }
      case "goto": case "switch": case "return": case "unreachable": break;
    }
    // Laws 5 and 9: no effect occurrence, and no completion branch, is emitted twice. The occurrence is the node, the
    // step and the selection executed.
    let occurrence: string | null = null;
    switch (terminator.kind) {
      case "call": {
        if (terminator.callee.kind === "iterator") {
          if (!admitWork(meter, 1)) return violations;
          const role = terminator.callee.role;
          if (typeof role !== "string" && !admitWork(meter, 2)) return violations;
          occurrence = typeof role === "string" ? `iterator:${role}` : `iterator:${role.arm}:${role.member}`;
          if (role === "acquire" || role === "next") {
            if (!admitWork(meter, 6)) return violations;
            const base = terminator.destination === null ? undefined : body.places[terminator.destination]?.base;
            const owner = base?.kind === "local" ? body.locals[base.local] : undefined;
            if (owner?.role.kind !== "temporary" || owner.source !== null || owner.mode !== "local"
              || cellWrites[owner.id] !== 1 || handedOut[owner.id] !== 0)
              reportAt("receiver-stable", block.id, null);
          }
        }
        const callee = terminator.callee.kind === "direct" ? texts.callee(terminator.callee.resolution) : null;
        step(terminator.step, source, callee, null, terminator.destination, block.id, null);
        occurrence = terminator.callee.kind === "body" ? `body:${terminator.callee.instance.body}`
          : terminator.callee.kind === "construction" ? `construction:${terminator.callee.placement}`
          : terminator.callee.kind === "accessor" ? `accessor:${terminator.callee.role}`
          : terminator.callee.kind === "iterator" ? occurrence
            : terminator.callee.kind === "indirect" ? "call:indirect" : `call:${callee}`;
        break;
      }
      case "invoke": {
        const operation = texts.operation(terminator.operation);
        step(terminator.step, source, null, operation, terminator.destination, block.id, null);
        occurrence = `invoke:${operation}`;
        break;
      }
      case "await": {
        occurrence = terminator.kind;
        // Law 5: a suspension stands only in a body that can suspend.
        if (!context.source.asynchronous) reportAt("suspension-admitted", block.id, null);
        if (source === undefined) break;
        const reference = terminator.step;
        if (reference === null) {
          reportAt("protocol-step-exact", block.id, null);
          break;
        }
        const selected = named(reference, source);
        if (selected?.role !== "await") reportAt("protocol-step-exact", block.id, null);
        else if (source.node.kind === "AwaitExpression") {
          chargeWork(meter, 6);
          if (meter.exhausted) return violations;
          const protocol = source.protocols[reference.protocol];
          const action = protocol?.steps[reference.step];
          const decision = action?.operation.decision;
          if (protocol?.kind !== "await" || !protocol.asynchronous || protocol.steps.length !== 1 || action?.callee !== null
            || decision === undefined || (decision.execution.kind !== "invocation" || decision.execution.failure !== "unwind")
              && intrinsicAwaitRouteOf(decision) === null)
            reportAt("protocol-step-exact", block.id, null);
        }
        break;
      }
      case "yield": case "delegate": {
        occurrence = terminator.kind;
        if (!context.source.generator) reportAt("suspension-admitted", block.id, null);
        if (source === undefined) break;
        // The suspension of a yield or a delegation is the protocol itself: it names the protocol, and the step it
        // performs if one is listed.
        const reference = terminator.step;
        if (reference === null) {
          reportAt("protocol-step-exact", block.id, null);
          break;
        }
        const protocol = densePosition(reference.protocol, source.protocols.length) ? source.protocols[reference.protocol] : undefined;
        if (protocol === undefined || protocol.kind !== terminator.kind || reference.step !== 0 && named(reference, source) === undefined)
          reportAt("protocol-step-exact", block.id, null);
        break;
      }
      case "switch": {
        const result = completionOf(terminator.operand);
        if (terminator.step === null) {
          // A branch on the result of a completion test is the completion branch and names the step.
          if (result !== undefined) reportAt("protocol-step-exact", block.id, null);
          break;
        }
        // The branch names the `done` step whose result it reads: the same step, at the same node.
        if (result === undefined || result.protocol !== terminator.step.protocol || result.step !== terminator.step.step
          || !Object.is(result.node, terminator.tir.node)) reportAt("protocol-step-exact", block.id, null);
        else result.branched = true;
        // Law 6: the completion branch of an iteration has one canonical shape.
        const only = terminator.targets.length === 1 ? terminator.targets[0] : undefined;
        const constant = only !== undefined && densePosition(only.constant, body.constants.length) ? body.constants[only.constant] : undefined;
        const complete = constant !== undefined && constant.value.kind === "literal" && constant.value.value.kind === "boolean"
          && constant.value.value.value === true;
        const edges = controlAt(control.fixed, blockPosition);
        if (only === undefined || !complete || Object.is(edges[0]?.target, edges[1]?.target)) reportAt("completion-branch-canonical", block.id, null);
        // Law 5: the completion of a handle is one record, so a step has one completion branch.
        occurrence = "completion";
        break;
      }
      case "throw": occurrence = terminator.kind; break;
      case "check": case "indexed-test": case "goto": case "return": case "unreachable": break;
    }
    if (occurrence === null) continue;
    const identity = "step" in terminator && terminator.step !== null ? `${terminator.step.protocol}.${terminator.step.step}` : "-";
    const key = `${terminator.tir.node}\u0000${identity}\u0000${occurrence}`;
    if (effects.has(key)) reportAt("effect-site-unique", block.id, null);
    effects.add(key);
  }
  // Law 6: the result of a completion test is read by exactly one record, the branch that names its step; a test
  // whose result is never branched on, or is read elsewhere, has no completion edge a reader could identify.
  for (const [local, result] of completions) {
    if (!result.branched || read(cellReads, local, 0) !== 1) reportAt("protocol-step-exact", result.block, result.statement);
  }
  if (accessor !== null && operands !== null) {
    for (const finding of accessor.finish((local, writes) => read(cellWrites, local, 0) === writes && handedOut[local] === 0, operands.retain))
      violations.push(finding);
  }
  return violations;
}

function tupleIterationPrefix(body: MirBody, block: MirBlock, pattern: BindingPattern<TypedPhase>,
  elementPlace: PlaceId, lexical: boolean, meter: WorkMeter): { readonly position: number; readonly advance: MirStatement } | null {
  if (!admitWork(meter, 2)) return null;
  const lives: Extract<MirStatement, { readonly kind: "storage-live" }>[] = [];
  let position = 0;
  let waiting: MirStatement | undefined;
  if (lexical) while (position < block.statements.length) {
    if (!admitWork(meter, 1)) return null;
    waiting = block.statements[position];
    if (waiting?.kind !== "storage-live") break;
    lives.push(waiting);
    waiting = undefined;
    ++position;
  }
  interface Frame {
    readonly pattern: BindingPattern<TypedPhase>;
    readonly edge: { readonly node: NodeId; readonly slot: number } | null;
    place: PlaceId | null;
    position: number;
  }
  const frames: Frame[] = [{ pattern, edge: null, place: elementPlace, position: 0 }];
  const exactProjection = (place: PlaceId, node: NodeId, slot: number): PlaceId | null => {
    if (!admitWork(meter, 1)) return null;
    const base = body.places[place]?.base;
    return base?.kind === "place" && base.tir.body === body.body && base.tir.node === node
      && base.projection.kind === "element" && base.projection.index === slot ? base.place : null;
  };
  let livePosition = 0;
  for (let frame = frames.at(-1); frame !== undefined; frame = frames.at(-1)) {
    if (frame.position === frame.pattern.elements.nodes.length) { frames.pop(); continue; }
    if (!admitWork(meter, 1)) return null;
    const slot = frame.position++;
    const element = frame.pattern.elements.nodes[slot];
    if (element === undefined) return null;
    const binding = element.tsonic;
    if (binding.role === "hole") continue;
    if (binding.role === "pattern") {
      if (!admitWork(meter, 1) || element.name?.kind !== "ArrayBindingPattern") return null;
      frames.push({ pattern: element.name, edge: { node: element.id, slot }, place: null, position: 0 });
      continue;
    }
    if (!admitWork(meter, 4) || binding.role !== "binding" || binding.declaration.kind !== "local") return null;
    const statement = waiting ?? block.statements[position];
    waiting = undefined;
    if (statement?.kind !== "assign" || statement.step !== null || statement.tir.body !== body.body
      || statement.tir.node !== element.id || statement.value.kind !== "use" || statement.value.operand.kind !== "place") return null;
    const destination = body.places[statement.place]?.base;
    const local = destination?.kind === "local" ? body.locals[destination.local] : undefined;
    const source = binding.declaration.local;
    if (local === undefined || local.source === null || local.source.body !== source.body || local.source.local !== source.local) return null;
    if (lexical) {
      const live = lives[livePosition++];
      if (live?.local !== local.id || live.tir.body !== body.body || live.tir.node !== element.id) return null;
    }
    let parent = exactProjection(statement.value.operand.place, element.id, slot);
    for (let depth = frames.length - 1; parent !== null && depth >= 0; --depth) {
      const ancestor = frames[depth];
      if (ancestor === undefined) return null;
      if (ancestor.place !== null) {
        if (ancestor.place !== parent) return null;
        break;
      }
      if (ancestor.edge === null) return null;
      ancestor.place = parent;
      parent = exactProjection(parent, ancestor.edge.node, ancestor.edge.slot);
    }
    if (parent === null) return null;
    ++position;
  }
  if (livePosition !== lives.length || !admitWork(meter, 1)) return null;
  const advance = waiting ?? block.statements[position];
  return advance === undefined ? null : { position, advance };
}

/** What the decision of a projected place says: whether it requires a check, and how its receiver is reached where the decision is an access. */
interface ViewDecision {
  readonly check: CheckRequirement | { readonly kind: "branch" };
  readonly receiver: ReceiverAccess | null;
}

/** An access through an accessor is a call, not a view: it decides nothing about a place. */
function decisionOfLocation(location: AccessLocation): ViewDecision | null {
  return location.kind === "data" ? { check: location.check, receiver: location.receiver } : null;
}

function sourceSelectsAccessor(source: SourceNode | undefined): boolean {
  const node = source?.node;
  if (node?.kind !== "PropertyAccessExpression" && node?.kind !== "ElementAccessExpression") return false;
  const payload = node.tsonic;
  return "selection" in payload && payload.selection.kind === "decided"
    && payload.selection.decision.decision.location.kind === "accessor";
}

/**
 * The decision of a view. A field carries its member decision. A narrowed view is decided by the narrowing of its
 * node. Every other view is decided by the access its node selected, when the node selected one.
 */
function decisionOfView(base: ProjectedBase, source: SourceNode | undefined): ViewDecision | null {
  if (base.projection.kind === "field") return decisionOfLocation(base.projection.member.decision.location);
  if (base.projection.kind === "initialization-field") return { check: { kind: "none" }, receiver: "by-reference" };
  if (source === undefined) return null;
  const payload = source.node.tsonic;
  if (base.projection.kind === "refined") {
    if (source.node.kind === "BindingElement" && source.node.tsonic.role === "field-binding" && source.node.tsonic.present !== null)
      return { check: { kind: "branch" }, receiver: null };
    if (source.node.kind === "BinaryExpression" && source.node.tsonic.role === "short-circuit" && source.node.tsonic.selection.kind === "coalesce")
      return { check: { kind: "branch" }, receiver: null };
    const narrowing = payload !== null && "narrowing" in payload ? payload.narrowing : null;
    return { check: narrowing !== null && narrowing.kind !== "identity" ? { kind: "required", failure: narrowing.failure } : { kind: "none" }, receiver: null };
  }
  if (base.projection.kind === "index" && source.node.kind === "ElementAccessExpression" && "index" in source.node.tsonic) {
    const decision = source.node.tsonic.index;
    return { check: { kind: "required", failure: decision.failure }, receiver: decision.holding };
  }
  if (base.projection.kind === "index" && source.node.kind === "ForOfStatement" && source.node.tsonic.role === "indexed")
    return { check: { kind: "branch" }, receiver: source.node.tsonic.index.holding };
  if (payload === null || !("selection" in payload) || payload.selection === null || payload.selection.kind !== "decided") return null;
  return decisionOfLocation(payload.selection.decision.decision.location);
}

type ProjectedBase = Extract<MirPlaceBase, { readonly kind: "place" | "checked" }>;

/** Whether the construction a node selected is pure. A node that selected none says nothing against a statement. */
function pureConstruction(source: SourceNode): boolean {
  const payload = source.node.tsonic;
  return payload === null || !("construction" in payload) || payload.construction.kind !== "decided"
    || payload.construction.decision.decision.execution.kind === "pure";
}

/** The record that wrote the result of a completion test, and whether its one branch was found. */
interface CompletionResult {
  readonly protocol: number;
  readonly step: number;
  readonly node: NodeId;
  readonly block: BlockId;
  readonly statement: number | null;
  branched: boolean;
}

/** The stable checked places an edge hands on: `log[0 .. visible)`, stamped with `count`. */
interface StableSet {
  readonly log: PlaceId[];
  readonly visible: number;
  readonly count: number;
}

type CheckedBase = Extract<MirPlaceBase, { readonly kind: "checked" }>;

/** The position of a projection kind among the six kinds. */
function viewKind(projection: Exclude<MirProjection, { readonly kind: "initialization-field" }>): number {
  switch (projection.kind) {
    case "field": return 0;
    case "index": return 1;
    case "element": return 2;
    case "deref": return 3;
    case "capture": return 4;
    case "refined": return 5;
  }
}

/** Whether two checked places of one node and one kind are the same view: one parent and, for an element, one index. */
function sameView(first: CheckedBase, second: CheckedBase): boolean {
  if (!Object.is(first.place, second.place)) return false;
  const one = first.projection;
  const other = second.projection;
  if (one.kind === "index" && other.kind === "index") {
    return one.operand.kind === "place" ? other.operand.kind === "place" && Object.is(one.operand.place, other.operand.place)
      : other.operand.kind === "constant" && Object.is(one.operand.constant, other.operand.constant);
  }
  if (one.kind === "element" && other.kind === "element") return Object.is(one.index, other.index);
  return one.kind === other.kind;
}
