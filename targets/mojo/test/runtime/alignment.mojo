from std.sys import align_of, exit
from tsonic_runtime.arm import (
    armof, deferarm, droparm, maybearm, optionalof, partsof, putarm, takearm, unionarm, unionwords, wordsin,
)
from tsonic_runtime.block import Releases, addressof, placeat
from tsonic_runtime.fault import Failure
from tsonic_runtime.place import takefrom


@align(64)
struct Native(Movable):
    var n: Int
    var ends: Pointer[Int, MutUntrackedOrigin]

    def __init__(out self, n: Int, ends: Pointer[Int, MutUntrackedOrigin]):
        self.n = n
        self.ends = ends

    def __deinit__(deinit self):
        self.ends[] += 1


def check(ok: Bool, what: String):
    if not ok:
        print("wrong:", what)
        exit(1)


def failnested(var item: Native) raises Failure:
    if item.n == 42:
        raise Failure("nested end", "end")


def nested(ends: Pointer[Int, MutUntrackedOrigin]):
    var parts = armof(Native(42, ends), 7)
    var work = Releases(addressof(parts), 1)
    deferarm[Native](parts.words, work)
    work.into(addressof(unionarm[Native](parts.words)), 2)
    check(len(work.entries) == 2 and work.advance() and work.step == 2, "payload before block")
    try:
        failnested(takefrom(placeat[Native](work.at)))
    except failure:
        work.fail(failure^)
    check(not work.advance() and len(work.entries) == 0, "last free after failure")
    try:
        work.finish()
        check(False, "lost end failure")
    except failure:
        check(failure.text == "nested end", "preserve nested failure")
    var plain = armof(Int32(1), 1)
    deferarm[Int32](plain.words, work)
    check(len(work.entries) == 0, "no allocation for inline arm")


def main():
    comptime assert align_of[Native]() == 64
    comptime assert unionwords[Native, Int32]() == 1
    var count = 0
    var ends = Pointer(to=count).unsafe_origin_cast[MutUntrackedOrigin]()
    for n in range(100):
        var parts = armof(Native(n, ends), 7)
        var wide = wordsin[unionwords[Native, String]()](parts)
        ref item = unionarm[Native](wide)
        check(Int(Pointer(to=item)) % 64 == 0 and item.n == n, "widened loan")
        var moved = takearm[Native](partsof(wide, 7))
        check(moved.n == n, "take after widening")
        _ = moved^
        putarm(wide, Native(n, ends))
        droparm[Native](wide)
        var value = optionalof[Native](maybearm[Native](Native(n, ends), 7), 7)
        check(value.value().n == n, "nullable arm")
        _ = value^
        check(count == 3 * (n + 1), "one end for each owner")
    check(not optionalof[Native](maybearm[Native](None, 7), 7), "absence")
    nested(ends)
    check(count == 301, "failed child ended once")
    print(count, "ends on aligned arms")
