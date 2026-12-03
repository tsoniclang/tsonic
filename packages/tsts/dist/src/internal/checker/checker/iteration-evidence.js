import { admitNativeChecker } from "../resource-admission.js";
import { Type_Target, TypeFlagsNever } from "../types.js";
export const sourceIterationEvidenceLimits = Object.freeze({
    maxUnionAlternatives: 4_096,
    maxUnionDepth: 64,
});
export function freezeExtensionCheckedIterationSelection(checker, selection) {
    switch (selection.iterationKind) {
        case undefined:
            break;
        case "for-in":
            Object.freeze(selection.mechanism);
            break;
        case "for-of":
            freezeForOfIterationMechanism(checker, selection.mechanism);
            break;
        case "for-await-of":
            freezeForAwaitOfIterationMechanism(checker, selection.mechanism);
            break;
    }
    Object.freeze(selection.subject);
    return Object.freeze(selection);
}
export function freezeExtensionCheckedYieldStarResult(result, asynchronous) {
    return Object.freeze({
        sourceIterableType: result.sourceIterableType,
        iterationTypes: Object.freeze({ ...result.iterationTypes }),
        mechanism: asynchronous
            ? freezeForAwaitOfIterationMechanism(undefined, result.mechanism)
            : freezeForOfIterationMechanism(undefined, result.mechanism),
    });
}
function hasIterationTypes(iterationTypes) {
    return iterationTypes.yieldType !== undefined
        || iterationTypes.returnType !== undefined
        || iterationTypes.nextType !== undefined;
}
function snapshotIterationTypes(iterationTypes) {
    return {
        yieldType: iterationTypes.yieldType,
        returnType: iterationTypes.returnType,
        nextType: iterationTypes.nextType,
    };
}
export function extensionIterationTypesMatch(left, right) {
    return left.yieldType === right.yieldType
        && left.returnType === right.returnType
        && left.nextType === right.nextType;
}
export function captureKnownIterableInstantiation(capture, sourceIterableType, iterationTypes, execution) {
    if (sourceIterableType === undefined || !hasIterationTypes(iterationTypes)) {
        return;
    }
    const iterableTargetType = Type_Target(sourceIterableType);
    if (iterableTargetType === undefined) {
        return;
    }
    admitNativeChecker(capture.checker, "work");
    const iterableSymbol = iterableTargetType.symbol;
    const declarations = captureIterationDeclarations(capture.checker, iterableSymbol);
    admitNativeChecker(capture.checker, "work");
    const valueDeclaration = iterableSymbol?.ValueDeclaration;
    admitNativeChecker(capture.checker, "retained", 3);
    const protocol = {
        resolutionKind: "known-iterable-instantiation",
        sourceIterableType,
        iterationTypes: snapshotIterationTypes(iterationTypes),
        iterableTargetType,
        iterableSymbol,
        iterableValueDeclaration: valueDeclaration,
        iterableDeclarations: declarations,
    };
    capture.mechanism = {
        kind: "synchronous-iterator-protocol",
        sourceIterableType,
        protocol,
        execution,
    };
}
export function captureSelectedIteratorMember(capture, sourceIterableType, iteratorMethodSymbol, iteratorMethodType, iteratorType, iterationTypes, execution) {
    if (sourceIterableType === undefined
        || iteratorMethodSymbol === undefined
        || iteratorMethodType === undefined
        || iteratorType === undefined
        || !hasIterationTypes(iterationTypes)) {
        return;
    }
    const declarations = captureIterationDeclarations(capture.checker, iteratorMethodSymbol);
    admitNativeChecker(capture.checker, "work");
    const valueDeclaration = iteratorMethodSymbol.ValueDeclaration;
    admitNativeChecker(capture.checker, "retained", 3);
    const protocol = {
        resolutionKind: "selected-iterator-member",
        sourceIterableType,
        iterationTypes: snapshotIterationTypes(iterationTypes),
        iteratorMethodSymbol,
        iteratorMethodValueDeclaration: valueDeclaration,
        iteratorMethodDeclarations: declarations,
        iteratorMethodType,
        iteratorType,
    };
    capture.mechanism = {
        kind: "synchronous-iterator-protocol",
        sourceIterableType,
        protocol,
        execution,
    };
}
function captureIterationDeclarations(checker, symbol) {
    admitNativeChecker(checker, "work");
    const declarations = symbol?.Declarations;
    admitNativeChecker(checker, "retained");
    const complete = [];
    const count = declarations?.length ?? 0;
    for (let position = 0; position < count; position += 1) {
        admitNativeChecker(checker, "work");
        admitNativeChecker(checker, "retained");
        complete.push(declarations[position]);
    }
    return Object.freeze(complete);
}
function withFinalIterationTypes(protocol, iterationTypes) {
    if (protocol.resolutionKind === "known-iterable-instantiation") {
        return {
            resolutionKind: protocol.resolutionKind,
            sourceIterableType: protocol.sourceIterableType,
            iterationTypes: snapshotIterationTypes(iterationTypes),
            iterableTargetType: protocol.iterableTargetType,
            iterableSymbol: protocol.iterableSymbol,
            iterableValueDeclaration: protocol.iterableValueDeclaration,
            iterableDeclarations: protocol.iterableDeclarations,
        };
    }
    return {
        resolutionKind: protocol.resolutionKind,
        sourceIterableType: protocol.sourceIterableType,
        iterationTypes: snapshotIterationTypes(iterationTypes),
        iteratorMethodSymbol: protocol.iteratorMethodSymbol,
        iteratorMethodValueDeclaration: protocol.iteratorMethodValueDeclaration,
        iteratorMethodDeclarations: protocol.iteratorMethodDeclarations,
        iteratorMethodType: protocol.iteratorMethodType,
        iteratorType: protocol.iteratorType,
    };
}
export function setExtensionProtocolMechanismKind(capture, kind, iterationTypes) {
    const mechanism = capture.mechanism;
    if (mechanism === undefined || mechanism.kind === "union") {
        return;
    }
    if (mechanism.kind !== "synchronous-iterator-protocol") {
        capture.mechanism = undefined;
        return;
    }
    if (kind === "synchronous-iterator-protocol")
        return;
    admitNativeChecker(capture.checker, "retained", 3);
    const protocol = withFinalIterationTypes(mechanism.protocol, iterationTypes);
    if (kind === "asynchronous-iterator-protocol") {
        capture.mechanism = { kind, sourceIterableType: mechanism.sourceIterableType, protocol };
        return;
    }
    capture.mechanism = { kind, sourceIterableType: mechanism.sourceIterableType, protocol };
}
function isForOfAtomicIterationMechanism(mechanism) {
    return mechanism.kind === "synchronous-iterator-protocol"
        || mechanism.kind === "array-like-index"
        || mechanism.kind === "string-code-unit-index"
        || mechanism.kind === "untyped-dynamic-iteration";
}
function isForAwaitOfAtomicIterationMechanism(mechanism) {
    return mechanism.kind === "asynchronous-iterator-protocol"
        || mechanism.kind === "synchronous-iterator-adapted-to-async"
        || mechanism.kind === "array-like-index-adapted-to-async"
        || mechanism.kind === "string-code-unit-index-adapted-to-async"
        || mechanism.kind === "untyped-dynamic-iteration";
}
export function isForOfIterationMechanism(mechanism, checker) {
    return mechanism.kind !== "union" ? isForOfAtomicIterationMechanism(mechanism)
        : everyIterationAlternative(checker, mechanism.alternatives, isForOfAtomicIterationMechanism);
}
export function isForAwaitOfIterationMechanism(mechanism, checker) {
    return mechanism.kind !== "union" ? isForAwaitOfAtomicIterationMechanism(mechanism)
        : everyIterationAlternative(checker, mechanism.alternatives, isForAwaitOfAtomicIterationMechanism);
}
function everyIterationAlternative(checker, alternatives, accepts) {
    for (let position = 0; position < alternatives.length; position += 1) {
        admitNativeChecker(checker, "work");
        if (!accepts(alternatives[position]))
            return false;
    }
    return true;
}
function appendForOfAlternatives(checker, destination, mechanism) {
    if (mechanism.kind !== "union") {
        if (!isForOfAtomicIterationMechanism(mechanism))
            return false;
        admitNativeChecker(checker, "retained");
        destination.push(mechanism);
        return true;
    }
    const alternatives = mechanism.alternatives;
    for (let position = 0; position < alternatives.length; position += 1) {
        admitNativeChecker(checker, "work");
        const alternative = alternatives[position];
        if (!isForOfAtomicIterationMechanism(alternative)) {
            return false;
        }
        admitNativeChecker(checker, "retained");
        destination.push(alternative);
    }
    return true;
}
function appendForAwaitOfAlternatives(checker, destination, mechanism) {
    if (mechanism.kind !== "union") {
        if (!isForAwaitOfAtomicIterationMechanism(mechanism))
            return false;
        admitNativeChecker(checker, "retained");
        destination.push(mechanism);
        return true;
    }
    const alternatives = mechanism.alternatives;
    for (let position = 0; position < alternatives.length; position += 1) {
        admitNativeChecker(checker, "work");
        const alternative = alternatives[position];
        if (!isForAwaitOfAtomicIterationMechanism(alternative)) {
            return false;
        }
        admitNativeChecker(checker, "retained");
        destination.push(alternative);
    }
    return true;
}
export function combineExtensionProtocolMechanisms(capture, children, forAwaitOf) {
    if (capture.budget.exhausted) {
        capture.mechanism = undefined;
        return;
    }
    if (forAwaitOf) {
        admitNativeChecker(capture.checker, "retained");
        const alternatives = [];
        for (let position = 0; position < children.length; position += 1) {
            admitNativeChecker(capture.checker, "work");
            const mechanism = children[position].mechanism;
            if (mechanism === undefined || !appendForAwaitOfAlternatives(capture.checker, alternatives, mechanism)) {
                capture.mechanism = undefined;
                return;
            }
        }
        capture.mechanism = combinedMechanism(capture.checker, alternatives);
        return;
    }
    admitNativeChecker(capture.checker, "retained");
    const alternatives = [];
    for (let position = 0; position < children.length; position += 1) {
        admitNativeChecker(capture.checker, "work");
        const mechanism = children[position].mechanism;
        if (mechanism === undefined || !appendForOfAlternatives(capture.checker, alternatives, mechanism)) {
            capture.mechanism = undefined;
            return;
        }
    }
    capture.mechanism = combinedMechanism(capture.checker, alternatives);
}
function nonempty(values) {
    return values.length !== 0;
}
function combinedMechanism(checker, alternatives) {
    if (!nonempty(alternatives))
        return undefined;
    if (alternatives.length === 1) {
        admitNativeChecker(checker, "work");
        return alternatives[0];
    }
    admitNativeChecker(checker, "retained");
    return { kind: "union", alternatives };
}
export function createChildExtensionIterationCapture(capture) {
    admitNativeChecker(capture.checker, "retained");
    return { checker: capture.checker, executable: capture.executable, budget: capture.budget, mechanism: undefined };
}
function setFallbackMechanism(capture, alternatives, forAwaitOf) {
    if (capture.budget.exhausted || alternatives.length === 0) {
        capture.mechanism = undefined;
        return;
    }
    if (forAwaitOf) {
        admitNativeChecker(capture.checker, "retained");
        const typed = [];
        for (const alternative of alternatives) {
            if (!isForAwaitOfAtomicIterationMechanism(alternative)) {
                capture.mechanism = undefined;
                return;
            }
            admitNativeChecker(capture.checker, "retained");
            typed.push(alternative);
        }
        capture.mechanism = combinedMechanism(capture.checker, typed);
        return;
    }
    admitNativeChecker(capture.checker, "retained");
    const typed = [];
    for (const alternative of alternatives) {
        if (!isForOfAtomicIterationMechanism(alternative)) {
            capture.mechanism = undefined;
            return;
        }
        admitNativeChecker(capture.checker, "retained");
        typed.push(alternative);
    }
    capture.mechanism = combinedMechanism(capture.checker, typed);
}
export function captureExtensionArrayOrStringIteration(capture, forAwaitOf, arrayType, selectedIndexType, stringType) {
    admitNativeChecker(capture.checker, "retained");
    const alternatives = [];
    if (stringType !== undefined) {
        admitNativeChecker(capture.checker, "retained", 2);
        alternatives.push(forAwaitOf
            ? { kind: "string-code-unit-index-adapted-to-async", sourceIterableType: stringType }
            : { kind: "string-code-unit-index", sourceIterableType: stringType });
    }
    if (arrayType !== undefined && selectedIndexType !== undefined && (arrayType.flags & TypeFlagsNever) === 0) {
        admitNativeChecker(capture.checker, "retained", 2);
        alternatives.push(forAwaitOf
            ? { kind: "array-like-index-adapted-to-async", sourceIterableType: arrayType, selectedIndexType }
            : { kind: "array-like-index", sourceIterableType: arrayType, selectedIndexType });
    }
    setFallbackMechanism(capture, alternatives, forAwaitOf);
}
export function createExtensionIterationProtocolSelectionCapture(checker, executable) {
    admitNativeChecker(checker, "retained", 2);
    return {
        checker,
        executable,
        budget: {
            remainingUnionAlternatives: sourceIterationEvidenceLimits.maxUnionAlternatives,
            exhausted: false,
        },
        mechanism: undefined,
    };
}
export function createExtensionForInIterationSelection(checker, statement, sourceIterableType, sourceElementType) {
    admitNativeChecker(checker, "retained", 3);
    return Object.freeze({
        subject: Object.freeze({ kind: "for-in", node: statement }),
        iterationKind: "for-in",
        sourceIterableType,
        sourceElementType,
        mechanism: Object.freeze({ kind: "property-key-enumeration" }),
    });
}
function freezeForOfIterationMechanism(checker, mechanism) {
    if (mechanism.kind === "union") {
        const alternatives = mechanism.alternatives;
        for (let position = 0; position < alternatives.length; position += 1) {
            admitNativeChecker(checker, "work");
            freezeForOfAtomicIterationMechanism(alternatives[position]);
        }
        Object.freeze(alternatives);
        return Object.freeze(mechanism);
    }
    return freezeForOfAtomicIterationMechanism(mechanism);
}
function freezeForAwaitOfIterationMechanism(checker, mechanism) {
    if (mechanism.kind === "union") {
        const alternatives = mechanism.alternatives;
        for (let position = 0; position < alternatives.length; position += 1) {
            admitNativeChecker(checker, "work");
            freezeForAwaitOfAtomicIterationMechanism(alternatives[position]);
        }
        Object.freeze(alternatives);
        return Object.freeze(mechanism);
    }
    return freezeForAwaitOfAtomicIterationMechanism(mechanism);
}
function freezeForOfAtomicIterationMechanism(mechanism) {
    switch (mechanism.kind) {
        case "synchronous-iterator-protocol":
            freezeSelectedIterationProtocol(mechanism.protocol);
            return Object.freeze(mechanism);
        case "array-like-index":
            return Object.freeze(mechanism);
        case "string-code-unit-index":
            return Object.freeze(mechanism);
        case "untyped-dynamic-iteration":
            return Object.freeze(mechanism);
    }
}
function freezeForAwaitOfAtomicIterationMechanism(mechanism) {
    switch (mechanism.kind) {
        case "asynchronous-iterator-protocol":
        case "synchronous-iterator-adapted-to-async":
            freezeSelectedIterationProtocol(mechanism.protocol);
            return Object.freeze(mechanism);
        case "array-like-index-adapted-to-async":
            return Object.freeze(mechanism);
        case "string-code-unit-index-adapted-to-async":
            return Object.freeze(mechanism);
        case "untyped-dynamic-iteration":
            return Object.freeze(mechanism);
    }
}
function freezeSelectedIterationProtocol(protocol) {
    Object.freeze(protocol.iterationTypes);
    return Object.freeze(protocol);
}
//# sourceMappingURL=iteration-evidence.js.map