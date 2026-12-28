from std.atomic import Ordering, fence
from std.sys import align_of, size_of


def byte_size[T: AnyType]() -> UInt64:
    return UInt64(size_of[T]())


def byte_alignment[T: AnyType]() -> UInt64:
    return UInt64(align_of[T]())


def fence_acquire():
    fence[Ordering.acquire]()

def fence_release():
    fence[Ordering.release]()

def fence_acquire_release():
    fence[Ordering.acquire_release]()

def fence_sequential():
    fence[Ordering.sequential]()
