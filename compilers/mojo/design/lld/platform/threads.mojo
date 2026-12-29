# libs/platform/mojo/src/native/threads.mojo
# Linux wait and wake only read the address of the turn word. Use lend.
# The Darwin OS lock mutates its Atomic[UInt32] through _lendstate.
# Keep the sole conversion in runtime/storage/place.mojo.
def cell[T: Movable & Deinitable](ref place: Atomic[T]) -> ref[Change] Atomic[T]:
    """Access an atomic word only through the runtime's restricted atomic operation."""
    ...
