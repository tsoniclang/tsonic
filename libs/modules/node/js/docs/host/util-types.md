## node:util/types

No product file and no public exports. `node:util/types` is not offered by the library.

### Reason

Every Node `util.types` predicate asks whether a platform object is one of JavaScript's exotic or built-in object representations: `ArrayBuffer`, `SharedArrayBuffer`, typed arrays, `DataView`, boxed primitives, `Date`, `RegExp`, `Map`, `Set`, their iterators, `WeakMap`, `WeakSet`, generator functions/objects, `Promise`, `Arguments`, `Proxy`, native `Error`, or V8 internals. None of those kinds can cross the Tsonic public form:

- Tsonic bytes cross as `Slice<uint8>` inputs and owned `uint8[]` results, never as `ArrayBuffer`, `Uint8Array` views or `DataView`.
- Tsonic `Map` and `Set` are language containers, not guaranteed to be the platform's `Map`/`Set` objects; other platforms implement them differently, so testing platform identity would give different answers per library.
- `Task<T>` is a language task, not a platform `Promise`; Tsonic functions are language functions, not guaranteed to be native async/generator function objects; Tsonic classes are library values, not boxed primitives or `Date`/`RegExp` handles.
- `Proxy`, symbols, arguments objects, iterators-as-values and Weak collections are not in the public form (the external contract leaves out `Proxy` and prototype/reflection forms).
- A program cannot manufacture or receive a value of these platform kinds through any `node:` host module, so every predicate would see either a value whose answer is implementation identity (wrong on another library) or values for which the answer is always `false`.

Exposing an untyped `Unknown` parameter here would violate the rule that public APIs do not take `Unknown` when the operation can never see the value in Tsonic, and it would add no portable capability. The language already knows the static type of every value; programs that need a type check use their own typed class or field, not runtime reflection.

### Omitted predicates

`isAnyArrayBuffer`, `isArrayBuffer`, `isSharedArrayBuffer`, `isArrayBufferView`, `isAsyncFunction`, `isBigInt64Array`, `isBigIntObject`, `isBigUint64Array`, `isBooleanObject`, `isBoxedPrimitive`, `isDataView`, `isDate`, `isFloat16Array`, `isFloat32Array`, `isFloat64Array`, `isGeneratorFunction`, `isGeneratorObject`, `isInt8Array`, `isInt16Array`, `isInt32Array`, `isMap`, `isMapIterator`, `isNativeError`, `isNumberObject`, `isPromise`, `isRegExp`, `isSet`, `isSetIterator`, `isStringObject`, `isSymbolObject`, `isTypedArray`, `isUint8Array`, `isUint8ClampedArray`, `isUint16Array`, `isUint32Array`, `isWeakMap`, `isWeakSet`, `isArgumentsObject`, `isProxy`, `isExternal`, `isModuleNamespaceObject`, `isKeyObject` and `isCryptoKey`. All are omitted for the same reason: the platform object kinds they test are not values that cross the Tsonic public form.

### Tests

No product tests; the scope test simply confirms that `node:util/types` has no exported form and no `src/util/types.ts` file. Any future typed predicate would first need a public value kind that can actually cross.
