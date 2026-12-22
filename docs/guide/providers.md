# External contracts and providers

[Compiler guide](../README.md) / Integrate an external operation

There are two decisions at this boundary. The frontend checks what a declaration promises. The JavaScript target selects an implementation for a specific declaration and contract revision. The party supplying the provider must verify its behavior, including what happens on import.

## 1. Pin a declaration

Suppose `native.ts` consists of this one line, including a final LF.

```ts
export declare function abs(value: int32): int32;
```

A signed 32-bit result cannot represent the magnitude of the minimum signed integer. This example records the precondition directly on the input. The following is a `contracts.json` example.

```json
{
  "modules": [{
    "source": "native.ts",
    "revision": "magnitude-1",
    "text": "export declare function abs(value: int32): int32;\n",
    "operations": [{
      "start": 0,
      "failure": "Never",
      "affinity": "Independent",
      "reentrant": false,
      "obligation": null,
      "parameters": [{
        "normalWrite": "None",
        "failureWrite": "None",
        "retained": false,
        "callback": "Never",
        "condition": "ExcludeSignedMinimum",
        "obligation": null
      }]
    }]
  }]
}
```

The declaration must be in the source inventory. Match the exact text including line endings. Use ordered operations with zero-based UTF-16 starts at the declaration's first token, including `export`. Supply one parameter record per input in signature order.

| Contract field | Meaning |
| --- | --- |
| `failure`, `affinity`, `reentrant` | `Never` or `MayFail`, `Independent` or `CallingThread`, and a boolean describing reentry |
| `normalWrite`, `failureWrite` | Independently choose `None`, `Contents` or `Replace` for each exit. A content write and replacement have different effects on a caller's facts. |
| `retained`, `callback` | Whether the provider retains an input and whether a callback is invoked `Never`, `DuringCall` or `Retained` |
| `condition` | `None`, `ExcludeSignedMinimum` or `Residual` |
| `obligation` | An operation-level obligation or null. On a parameter, supply a nonempty label for `Residual` and null for the other conditions. |

In memory, build an `ExternalParameter` per argument, an `ExternalOperation` per declaration and an `ExternalModule(key, revision, text, operations)`. Pass that module as the fifth argument of the matching `SourceInput`. [Contract admission](../../src/project/contracts.ts)

## 2. Check the caller

```ts
// magnitude.ts
import { abs } from "./native.js";

export function magnitude(value: int32): int32 | null {
    if (value === -2147483648) return null;
    return unsafe(() => abs(value));
}
```

The guard enforces the condition for dynamic input. The literal synchronous zero-argument arrow acknowledges this one selected external call. It cannot grant an invalid loan, permit an impossible known argument, suppress release or authorize an external call during required evaluation. Residual obligations remain the wrapper author's responsibility. [Boundary rules](../../spec/current/BOUNDARIES.md)

## 3. Identify the provider

This `providers.json` **template** shows the expected fields. Replace the angle-bracket labels with identifiers from a real provider review and import-only run. Set `inert` to true only when that claim is established.

```json
{
  "bindings": [{
    "source": "native.ts",
    "start": 0,
    "revision": "magnitude-1",
    "specifier": "./magnitude-provider.mjs",
    "symbol": "abs",
    "convention": "Values",
    "evidence": {
      "artifact": "<implementation identifier>",
      "dependencyClosure": "<reviewed dependencies>",
      "importOnlyRun": "<fresh process record>",
      "inert": true,
      "profile": "Node"
    }
  }]
}
```

After establishing the evidence, compile from the directory containing these inputs. Adjust the path to the built driver. Resolve a relative provider specifier from the **generated module**. The provider owner must make the artifact available there.

```sh
node ../tsonic-javascript/dist/driver.js \
  --contracts contracts.json --providers providers.json \
  --out out/magnitude --library magnitude.ts --export magnitude native.ts
```

The driver consumes metadata without importing an arbitrary provider. Its manifest records the required bindings. In memory, use `new LoadingEvidence(artifact, closure, run, true, profile)` and `new JavaScriptBinding(declaration, revision, specifier, symbol, evidence, convention)`. The profiles are `Node` and `NodeWorker`. A binding must match the selected profile.

### Physical contract

`Values` is the default. Mutable external operations require `Locations`. Each mutable input contributes a base and a selector. For a mutable result add a trailing output array, return the base and write the selector into the array. The provider must preserve the checked ownership, write, callback and failure contracts even when it throws.

For a real, repository-owned example see the [compiler platform manifest](https://github.com/tsoniclang/tsonic-javascript/blob/26a67fee0a5214f8301a53a1660e70b194325fdc/runtime/node.json), [fresh-process verification](https://github.com/tsoniclang/tsonic-javascript/blob/26a67fee0a5214f8301a53a1660e70b194325fdc/scripts/verify-platform.mjs) and [binding reader](https://github.com/tsoniclang/tsonic-javascript/blob/26a67fee0a5214f8301a53a1660e70b194325fdc/src/manifests.ts). A successful import by itself cannot establish the absence of observable startup effects across the dependency graph.

[← Node ESM](javascript.md) · [Next · Example catalog →](examples.md)
