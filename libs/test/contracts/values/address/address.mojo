def expose(p: Pointer[UInt8, MutUntrackedOrigin]) -> UInt64:
    return UInt64(Int(p))
