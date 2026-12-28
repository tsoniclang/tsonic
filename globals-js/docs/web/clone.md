## js:globals

### structuredClone

```ts
export function structuredClone<T extends Copyable>(value: T): T;
```

The argument is read for this call. The result is the language copy of the
argument, with exactly the independence or shared identity that its type
promises. A noncopyable owner fails the bound at compile time. A copy cannot
outlive its loans. Transfer lists and an arbitrary host object graph have no
such contract.

### Implementation

`src/clone.ts` calls `copy(value)`. It needs no native file. Calling the host
structured clone algorithm on a Tsonic class could lose its methods or private
state. The same source contract applies on every target.

### Cases

Check a scalar, an independent record copy, a class
with copy permission and a copied handle with shared identity. Check rejection
of a list and of an owner without Copyable separately from the successful programs.

### Files of clone

- `contract/cases/clone/host-copy.out`, `contract/cases/clone/host-copy.ts`
- `src/clone.ts`
