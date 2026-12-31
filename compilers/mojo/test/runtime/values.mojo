# Places, lists, slices, blocks and releases.
from std.sys import argv, exit
from tsonic_runtime.text import characterat, characterwidth
from tsonic_runtime.arm import armloan, armof, droparm, loanarm, loanwide, putarm, putbits, takearm, unionarm, widearm
from tsonic_runtime.block import Box, Releases, addressof, freeblock, makeblock, placeat
from tsonic_runtime.fault import Failure
from tsonic_runtime.list import appendone, appendlist, beginsuffix, checkedcount, insertone, detachafter, drainlist, poplast, removeat, resizelist, spentlist, tailof, takeelement
from tsonic_runtime.place import *
from tsonic_runtime.slice import checkedelement, exchangeat, firstpart, partfrom, partof, secondpart, splitcheck, readview, viewarray, viewlist


struct Report:
    var checks: Int
    var wrong: Int
    # The numbers of the owners, in the order of their releases.
    var order: String
    def __init__(out self): self.checks = 0; self.wrong = 0; self.order = String("")
    def same[T: Equatable & Writable](mut self, found: T, expected: T):
        self.checks += 1
        if found == expected: return
        self.wrong += 1
        print("wrong:", found, "for", expected)
    def text(mut self, found: String, expected: String): self.same(found, expected)
    def number(mut self, found: UInt32, expected: UInt32): self.same(found, expected)
    def ordered(mut self, expected: String):
        var found = self.order.copy()
        self.order = String("")
        self.text(found, expected)

struct Owner(Planned, not Deinitable):
    comptime Error = Failure
    var id: Int32
    var report: Pointer[Report, MutUntrackedOrigin]
    def __init__(out self, id: Int32, mut report: Report): self.id = id; self.report = Pointer(to=report).unsafe_origin_cast[MutUntrackedOrigin]()
    def release(deinit self) raises Failure:
        self.report[].order += String(self.id) + " "
        if self.id == 3: raise Failure("three", "place")

struct Quiet(Planned, not Deinitable):
    comptime Error = Never
    var id: Int32
    var report: Pointer[Report, MutUntrackedOrigin]
    def __init__(out self, id: Int32, mut report: Report): self.id = id; self.report = Pointer(to=report).unsafe_origin_cast[MutUntrackedOrigin]()
    def release(deinit self): self.report[].order += String(self.id) + " "

# A wildcard union loan in places can also refer to local strings.
# Check the projected origin and its last use without that unrelated loan.
def optionalplaces(mut r: Report):
    var maybe = Optional(String("there"))
    r.text(takeoption(lendmaybe(maybe))[], "there")
    r.text(takeoption(copymaybe(lendmaybe(maybe))), "there")
    r.text(takeoption(maybe^), "there")
    r.same(lendmaybe(Optional[String](None)) is None, True)

def places(mut r: Report):
    var text = String("a long text that has a block of its own")
    r.text(lend(text)[], text)
    lendmut(text)[] += "!"
    r.same(exchangeplace(text, String("other")).byte_length(), 40)
    r.text(text, "other")
    r.text(takearm[String](armof(String("in the parts of a union, longer than the small form"), 2)), "in the parts of a union, longer than the small form")
    var loan = armloan(lend(text), 5)
    r.number(loan.tag, 5)
    r.text(loanarm[Pointer[String, Read]](loan)[], "other")
    r.same(loanwide[Int64](widearm(Int64(-9), 1)), -9)
    var words = Array[UInt64, 3](fill=0)
    var nine = Array[UInt8, 9](fill=37)
    putbits(words, lend(nine))
    r.same(unionarm[Array[UInt8, 16]](words)[8], UInt8(37))
    r.same(unionarm[Array[UInt8, 16]](words)[9], UInt8(0))
    var one = UInt8(42)
    putbits(words, lend(one))
    r.same(unionarm[UInt8](words), UInt8(42))
    r.same(unionarm[Array[UInt8, 16]](words)[1], UInt8(37))
    putarm(words, String("in the words of a union, longer than the small form"))
    r.text(unionarm[String](words), "in the words of a union, longer than the small form")
    droparm[String](words)
    var space = Space[String]()
    space.fill(String("in a space that is filled later than its declaration"))
    space.at() += "."
    r.text(space.take(), "in a space that is filled later than its declaration.")

def lists(mut r: Report) raises Failure:
    var growing: List[Int32] = [1]
    var suffix: List[Int32] = []
    beginsuffix(suffix, 1, readview(viewlist(growing)))
    r.same(len(suffix), 0)
    appendone(suffix, 2)
    appendlist(growing, suffix^)
    r.same(len(growing), 2)
    r.same(growing[0], 1)
    r.same(growing[1], 2)
    var fixed: Array[Int32, 2] = [1, 2]
    checkedelement(viewarray(fixed), 1, "fixed:1") = 17
    r.same(readview(viewarray(fixed))[1], 17)
    r.same(fixed[1], 17)
    try:
        exchangeat(viewarray(fixed), 2, 2, "fixed:2")
        r.same(True, False)
    except failure:
        r.text(failure.text, "The index is out of range")
        r.text(String(failure.place), "fixed:2")
    var numbers: List[Int32] = [1, 2, 3, 4, 5]
    try:
        checkedelement(viewlist(numbers), 5, "numbers:5") = 12
        r.same(True, False)
    except failure:
        r.text(failure.text, "The index is out of range")
        r.text(String(failure.place), "numbers:5")
    r.same(checkedelement(readview(viewlist(numbers)), 4, "numbers:4"), 5)
    r.same(poplast(numbers).value(), 5)
    r.same(removeat(numbers, 1, "p"), 2)
    resizelist(numbers, 5, Int32(9))
    r.same(len(numbers), 5)
    r.same(numbers[4], 9)
    try:
        _ = removeat(numbers, 5, "p")
        r.same(True, False)
    except failure: r.checks += 1
    exchangeat(partof(Span(lendmut(numbers)[]), 1, 4, "p"), 0, 2, "p")
    r.same(numbers[1], 9)
    r.same(len(partfrom(Span(lendmut(numbers)[]), 2, "p")), 3)
    splitcheck(5, 5, "p")
    r.same(len(firstpart(Span(numbers), 2)), 2)
    r.same(secondpart(Span(numbers), 2)[0], numbers[2])
    var owners = List[Quiet]()
    for i in range(7, 10): owners.append(Quiet(Int32(i), r))
    releasemaybe(takeelement(viewlist(owners), 0))
    releaselist(tailof(viewlist(owners), 1))
    spentlist(owners^)
    r.ordered("7 9 8 ")
    var more = List[Quiet]()
    for i in range(1, 6): more.append(Quiet(Int32(i), r))
    releaselist(detachafter(more, 3))
    r.ordered("5 4 ")
    releaselist(drainlist(more))
    r.ordered("3 2 1 ")
    releaselist(more^)
    var pair: Array[Quiet, 2] = [Quiet(1, r), Quiet(2, r)]
    releasearray(pair^)
    r.ordered("2 1 ")

# The source cases close tasks through the loop. A native owner can fail without a loop too.
def failedreleases(mut r: Report) raises Failure:
    var items = List[Owner]()
    for i in range(1, 5): items.append(Owner(Int32(i), r))
    try:
        releaselist(detachafter(items, 1))
        r.same(True, False)
    except failure: r.text(failure.text, "three")
    r.same(len(items), 1)
    r.ordered("4 3 2 ")
    items.append(Owner(3, r))
    try:
        releaselist(items^)
        r.same(True, False)
    except failure: r.text(failure.text, "three")
    r.ordered("3 1 ")
    var fixed: Array[Owner, 3] = [Owner(2, r), Owner(3, r), Owner(4, r)]
    try:
        releasearray(fixed^)
        r.same(True, False)
    except failure: r.text(failure.text, "three")
    r.ordered("4 3 2 ")

def characters(mut r: Report):
    var text = String("äb😀c")
    var at = 0
    for code in [0xE4, 0x62, 0x1F600, 0x63]:
        r.number(characterat(text, at), UInt32(code))
        at += Int(characterwidth(UInt32(code)))
    r.same(at, 8)


def clearitems(mut r: Report) raises Failure:
    var items = List[Owner](capacity=32)
    var capacity = items.capacity()
    try:
        items.append(Owner(3, r))
        try:
            releaselist(drainlist(items))
            r.same(True, False)
        except failure:
            r.text(failure.text, "three")
        r.ordered("3 ")
        r.same(items.capacity(), capacity)
        for i in range(32):
            items.append(Owner(1, r))
        r.same(items.capacity(), capacity)
        releaselist(drainlist(items))
        r.same(items.capacity(), capacity)
        r.order = String("")
    finally:
        releaselist(items^)


def blocks(mut r: Report):
    var box = Box(String("a text in a block of its own, which is long enough"))
    box.at() += "!"
    r.text(box^.take(), "a text in a block of its own, which is long enough!")
    var block = makeblock(Int64(5))
    r.same(block[], 5)
    freeblock(block)

def main():
    if len(argv()) > 1:
        _ = checkedcount(Int(0xffffffff) + 1)
    var r = Report()
    try:
        clearitems(r)
        optionalplaces(r); places(r); lists(r); failedreleases(r); characters(r); blocks(r)
    except failure:
        print("failed", failure.text, failure.place)
        r.wrong += 1
    print(r.checks, "checks of values,", r.wrong, "wrong")
    if r.wrong > 0: exit(1)
