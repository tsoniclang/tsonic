# Storage origins

The three constructors implement [G1 and G2](../../../hld/03-loans-and-releases.md) at the original place. The argument determines the origin. No call accepts a separate choice of result origin.

```mojo
# runtime/storage/place.mojo
def lend[T: AnyType, //, O: ImmOrigin](ref[O] place: T) -> Pointer[T, O]:
    return Pointer(to=place)

def lendmut[T: AnyType, //, O: MutOrigin](ref[O] place: T) -> Pointer[T, O]:
    return Pointer(to=place)

# runtime/storage/object.mojo
def objectof[T: AnyType, //, O: ImmOrigin](ref[O] place: T) -> Pointer[NoneType, O]:
    return Pointer(to=place).unsafe_bitcast[NoneType]()
```

The read and mutable helpers take the address with the access and origin of the reference. The dispatch helper changes only the pointee type. Dispatch uses the selected receiver type at the other end. These helpers introduce no new mutability, lifetime or allocation.

In the writer, `holding` keeps the pointer of a matching projection. `save` uses an inferred local pointer for an initialized stack loan. A subsequent projection uses the same pointer and inherits its origin. The last access ends the native loan. Only a store into a selected carrier or a transfer through a declared signature can require a different representable origin. Shared must already supply the backing and lifetime at that boundary. Keep local origins through calls that accept them.

For each constructor a valid consumer may read the address before moving the owner. Moving a String first and consuming its pointer afterwards must fail Mojo's lifetime check. Check a typed field projection in the same way. A missing import, an invalid generic signature or a missing overload cannot count as a lifetime rejection.
