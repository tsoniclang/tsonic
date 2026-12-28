from std.atomic import Ordering, fence
from std.sys import align_of, size_of


def byte_size[T: AnyType]() -> UInt64:
    return UInt64(size_of[T]())


def byte_alignment[T: AnyType]() -> UInt64:
    return UInt64(align_of[T]())


def from_address(address: UInt64) -> Pointer[UInt8, MutUntrackedOrigin]:
    return Pointer[UInt8, MutUntrackedOrigin](unsafe_from_address=Int(address))

def read_i8(p: Pointer[Int8, ImmUntrackedOrigin]) -> Int8:
    return p.unsafe_load[volatile=True, invariant=False]()

def write_i8(p: Pointer[Int8, MutUntrackedOrigin], value: Int8):
    p.unsafe_store[volatile=True](value)

def read_u8(p: Pointer[UInt8, ImmUntrackedOrigin]) -> UInt8:
    return p.unsafe_load[volatile=True, invariant=False]()

def write_u8(p: Pointer[UInt8, MutUntrackedOrigin], value: UInt8):
    p.unsafe_store[volatile=True](value)

def read_i16(p: Pointer[Int16, ImmUntrackedOrigin]) -> Int16:
    return p.unsafe_load[volatile=True, invariant=False]()

def write_i16(p: Pointer[Int16, MutUntrackedOrigin], value: Int16):
    p.unsafe_store[volatile=True](value)

def read_u16(p: Pointer[UInt16, ImmUntrackedOrigin]) -> UInt16:
    return p.unsafe_load[volatile=True, invariant=False]()

def write_u16(p: Pointer[UInt16, MutUntrackedOrigin], value: UInt16):
    p.unsafe_store[volatile=True](value)

def read_i32(p: Pointer[Int32, ImmUntrackedOrigin]) -> Int32:
    return p.unsafe_load[volatile=True, invariant=False]()

def write_i32(p: Pointer[Int32, MutUntrackedOrigin], value: Int32):
    p.unsafe_store[volatile=True](value)

def read_u32(p: Pointer[UInt32, ImmUntrackedOrigin]) -> UInt32:
    return p.unsafe_load[volatile=True, invariant=False]()

def write_u32(p: Pointer[UInt32, MutUntrackedOrigin], value: UInt32):
    p.unsafe_store[volatile=True](value)

def read_i64(p: Pointer[Int64, ImmUntrackedOrigin]) -> Int64:
    return p.unsafe_load[volatile=True, invariant=False]()

def write_i64(p: Pointer[Int64, MutUntrackedOrigin], value: Int64):
    p.unsafe_store[volatile=True](value)

def read_u64(p: Pointer[UInt64, ImmUntrackedOrigin]) -> UInt64:
    return p.unsafe_load[volatile=True, invariant=False]()

def write_u64(p: Pointer[UInt64, MutUntrackedOrigin], value: UInt64):
    p.unsafe_store[volatile=True](value)

def fence_acquire():
    fence[Ordering.acquire]()

def fence_release():
    fence[Ordering.release]()

def fence_acquire_release():
    fence[Ordering.acquire_release]()

def fence_sequential():
    fence[Ordering.sequential]()
