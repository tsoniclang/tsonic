# libs/platform/mojo/src/native/threads.mojo
# Linux wait and wake only read the address of the turn word. Use lend.
# The Darwin OS lock mutates its Atomic[UInt32] through _lendstate.
# Keep the sole conversion in runtime/storage/place.mojo.
