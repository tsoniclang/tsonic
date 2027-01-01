from std.sys import align_of, exit
from tsonic_runtime.arm import (
    armof, maybearm, optionalof, partsof, putarm, takearm, unionarm, unionwords, wordsin,
)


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
        _ = takearm[Native](partsof(wide, 7))
        var value = optionalof[Native](maybearm[Native](Native(n, ends), 7), 7)
        check(value.value().n == n, "nullable arm")
        _ = value^
        check(count == 3 * (n + 1), "one end for each owner")
    check(not optionalof[Native](maybearm[Native](None, 7), 7), "absence")
    print(count, "ends on aligned arms")
