# Places, lists, slices, maps, blocks, positions and functions of the runtime, with owners that count their releases.
from std.hash import Hasher
from std.memory import ArcPointer
from std.sys import argv, exit
from tsonic_runtime.arm import armloan, armof, droparm, loanarm, loanwide, putarm, putbits, takearm, unionarm, widearm
from tsonic_runtime.block import Box, Releases, addressof, freeblock, makeblock, placeat
from tsonic_runtime.fault import Failure
from tsonic_runtime.list import appendone, appendlist, beginsuffix, checkedcount, insertone, clearplanned, drainlist, poplast, removeat, resizelist, shrinkplanned, spentlist, tailof, takeelement
from tsonic_runtime.map import (OrderedMap, Present, clearmap, excludekey, getcopy, includekey, needentry, nothingleft, putentry, putplanned,
    drainmap, releasemap, stepmap)
from tsonic_runtime.place import *
from tsonic_runtime.position import *
from tsonic_runtime.slice import checkedelement, exchangeat, firstpart, partfrom, partof, secondpart, splitcheck, readview, viewarray, viewlist
from tsonic_runtime.text import (characterat, comparetexts, containstext, countbytes, countcharacters, endstext, jointexts, splittext, startstext,
    textbytes, textfromcode)
from tsonic_runtime.unknown import absentvalue, handlevalue, numbervalue, unknownabsent, unknownnumber, unknowntext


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

def places(mut r: Report):
    var text = String("a long text that has a block of its own")
    r.text(lend(text)[], text)
    lendmut(text)[] += "!"
    r.same(exchangeplace(text, String("other")).byte_length(), 40)
    r.text(text, "other")
    var maybe = Optional(String("there"))
    r.text(lendmaybe(maybe).value()[], "there")
    r.text(takeoption(maybe^), "there")
    r.same(lendmaybe(Optional[String](None)) is None, True)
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
    shrinkplanned(more, 3)
    r.ordered("5 4 ")
    clearplanned(more)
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
        shrinkplanned(items, 1)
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
    var values = OrderedMap[Int32, Owner]()
    try:
        putplanned(values, 1, Owner(3, r))
        r.ordered("")
        try:
            putplanned(values, 1, Owner(7, r))
            r.same(True, False)
        except failure: r.text(failure.text, "three")
        r.ordered("3 ")
        var at = values.find(1)
        r.same(at >= 0, True)
        if at >= 0: r.same(values.valueat(at).id, 7)
    finally:
        releasemap(values^)
    r.ordered("7 ")

@fieldwise_init
struct Collision(Hashable, Equatable, TrivialRegisterPassable):
    var id: Int

    def __eq__(self, other: Self) -> Bool:
        return self.id == other.id

    def __hash__[H: Hasher](self, mut hasher: H):
        Int(0).__hash__(hasher)


def collisions(mut r: Report):
    var map = OrderedMap[Collision, Int]()
    var keys = OrderedMap[Collision, Present]()
    r.same(hash(Collision(0)), hash(Collision(1)))
    # Six reserved rows fit in eight slots. The unreserved set doubles
    # its table with its columns on insertion of the fifth row.
    map.reserve(6)
    for i in range(6):
        r.same(map.replace(Collision(i), i) is None, True)
        r.same(includekey(keys, Collision(i)), True)
        if i == 3: r.same(len(keys.table), 8)
        if i == 4: r.same(len(keys.table), 16)
    r.same(len(map.table), 8)
    r.same(map.replace(Collision(6), 6) is None, True)
    r.same(includekey(keys, Collision(6)), True)
    r.same(len(map.table), 16)
    r.same(map.take(Collision(1)).value(), 1)
    r.same(excludekey(keys, Collision(1)), True)
    r.same(map.replace(Collision(6), 16).value(), 6)
    r.same(includekey(keys, Collision(6)), False)
    r.same(map.replace(Collision(1), 11) is None, True)
    r.same(includekey(keys, Collision(1)), True)
    for i in range(2, 6):
        r.same(map.take(Collision(i)).value(), i)
        r.same(excludekey(keys, Collision(i)), True)
    # The next insertion closes the gaps without growing the table.
    r.same(map.replace(Collision(7), 17) is None, True)
    r.same(includekey(keys, Collision(7)), True)
    r.same(map.gaps, 0)
    r.same(len(map.table), 16)
    r.same(len(keys.table), 16)
    var expected: List[Int] = [0, 6, 1, 7]
    var entry = map.first()
    for id in expected:
        r.same(map.keyat(entry).id, id)
        r.same(map.find(Collision(id)), entry)
        r.same(keys.find(Collision(id)), entry)
        r.same(map.valueat(entry), 0 if id == 0 else id + 10)
        entry = map.following(entry)
    r.same(entry, -1)


def refill(mut r: Report):
    var map = OrderedMap[Int32, Quiet]()
    for i in range(1, 9):
        putplanned(map, Int32(i), Quiet(Int32(i), r))
    var capacity = map.values.capacity()
    for i in range(1, 7):
        takeoption(map.take(Int32(i))).release()
    r.ordered("1 2 3 4 5 6 ")
    # Reclaim the six gaps before appending to the full columns.
    putplanned(map, 9, Quiet(9, r))
    r.same(map.values.capacity(), capacity)
    r.same(map.gaps, 0)
    r.number(map.count(), 3)
    for i in range(10, 16):
        putplanned(map, Int32(i), Quiet(Int32(i), r))
    putplanned(map, 9, Quiet(90, r))
    r.ordered("9 ")
    releasemap(map^)
    r.ordered("15 14 13 12 11 10 90 8 7 ")


def maps(mut r: Report) raises Failure:
    r.same(needentry(0xfffffffe, "last"), Int(0xfffffffe))
    r.same(checkedcount(0xffffffff), Int(0xffffffff))
    var added: List[Int] = []
    appendone(added, Int(2))
    insertone(added, 0, Int(1))
    r.same(added[0] * 10 + added[1], 12)
    var map = OrderedMap[String, Int32]()
    for i in range(1000): putentry(map, String(i), Int32(i))
    for i in range(0, 1000, 2): _ = map.take(String(i))
    r.number(map.count(), 500)
    for i in range(1000): putentry(map, String(i), Int32(i + 1))
    var sum: Int32 = 0
    var entry = map.first()
    r.text(map.keyat(entry), "1")
    while entry >= 0:
        sum += map.valueat(entry)
        entry = map.following(entry)
    r.same(sum, 500500)
    r.same(map.find("nothing"), -1)
    r.same(getcopy(map, String("7")).value(), 8)
    r.same(needentry(map.find("7"), "p") >= 0, True)
    var set = OrderedMap[Int32, Present]()
    r.same(includekey(set, 5), True)
    r.same(includekey(set, 5), False)
    r.same(excludekey(set, 5), True)
    r.same(excludekey(set, 5), False)
    var quiet = OrderedMap[Int32, Quiet]()
    putplanned(quiet, 2, Quiet(21, r)); putplanned(quiet, 2, Quiet(22, r)); putplanned(quiet, 3, Quiet(23, r))
    r.ordered("21 ")
    clearmap(quiet)
    r.ordered("23 22 ")
    releasemap(quiet^)
    # One release fails: the others run, and the error comes out.
    var owners = OrderedMap[Int32, Owner]()
    for i in range(1, 6): nothingleft(owners.replace(Int32(i), Owner(Int32(i), r)))
    try:
        releasemap(owners^)
        r.same(True, False)
    except failure: r.text(failure.text, "three")
    r.ordered("5 4 3 2 1 ")

def widths(mut r: Report) raises Failure:
    var text = String("aä中😀!")
    var bytes: List[Int] = [0, 1, 3, 6, 10, 11]
    var units: List[UInt32] = [0, 1, 2, 3, 5, 6]
    var position = textstart(text)
    for i in range(len(bytes)):
        r.same(position.at, bytes[i])
        r.number(offset16(text, position, "p"), units[i])
        r.same(place16(text, units[i]).value().at, bytes[i])
        if i + 1 < len(bytes):
            position = nextplace(position).value()
    r.same(nextplace(position) is None, True)
    r.same(place16(text, 4) is None, True)
    r.same(place16(text, 7) is None, True)
    r.same(nextplace(textstart("")) is None, True)


def positions(mut r: Report) raises Failure:
    widths(r)
    var text = String("äb😀c")
    var second = nextplace(textstart(text)).value()
    r.same(second.at, 2)
    r.number(offset16(text, textend(text), "p"), 5)
    r.text(slicefrom(text, second, "p"), "b😀c")
    r.text(sliceto(text, second, previousplace(textend(text)).value(), "p"), "b😀")
    r.number(codeatplace(second).value(), 98)
    r.same(place16(text, 3) is None, True)
    r.same(place16(text, 4).value().at, 7)
    r.same(afterpart(second, "b😀").value().at, 7)
    r.same(findlastplace("abab", "ab").value().at, 2)
    r.same(findplace("abab", "ba").value().at, 1)
    r.same(findplace("abab", "bb") is None, True)
    r.same(findplacefrom(text, "😀", second, "p").value().at, 3)
    r.same(findplacefrom(text, "ä", second, "p") is None, True)
    r.same(findplacefrom(text, "", textend(text), "p").value().at, 8)
    r.same(findplace("", "").value().at, 0)
    r.same(findplacefrom("abab", "ab", Position("abab", 1), "p").value().at, 2)
    r.same(sameplace(second, second, "p"), True)
    r.same(compareplaces(textstart(text), second, "p") < 0, True)

def texts(mut r: Report) raises Failure:
    var text = String("äb😀c")
    r.number(countbytes(text), 8)
    r.number(countcharacters(text), 4)
    r.number(characterat(text, 3), 0x1F600)
    r.same(comparetexts("a", "b") < 0, True)
    r.same(comparetexts("ab", "a") > 0, True)
    r.same(comparetexts("a", "a"), 0)
    r.same(containstext(text, "b😀"), True)
    r.same(startstext(text, "b"), False)
    r.same(endstext(text, "c"), True)
    var parts = splittext("a,b,,c", ",", "p")
    r.same(len(parts), 4)
    r.text(jointexts(Span(lend(parts)[]), "-"), "a-b--c")
    r.same(len(textbytes(text)), 8)
    r.text(textfromcode(0x1F600).value(), "😀")
    r.same(textfromcode(0xD800) is None, True)

struct Handle(Movable):
    """Counts how often it ends."""
    var ends: ArcPointer[Int]

    def __init__(out self, ends: ArcPointer[Int]):
        self.ends = ends

    def __deinit__(deinit self):
        self.ends[] += 1


def unknowns(mut r: Report):
    var ends = ArcPointer(0)
    var first = handlevalue(Handle(ends))
    var second = first
    var third = second
    r.same(ends[], 0)
    r.same(not unknownabsent(third), True)
    r.same(unknowntext(third) is None, True)
    _ = first^
    r.same(ends[], 0)
    # Mojo ends a value after its last use, which is here.
    r.same(unknownabsent(third), False)
    r.same(ends[], 1)
    r.same(unknownabsent(absentvalue()), True)
    r.same(unknownnumber[DType.int32](numbervalue(Int64(7))).value(), 7)
    r.same(unknownnumber[DType.int8](numbervalue(Int64(700))) is None, True)


struct Key(Hashable, Equatable, Copyable):
    var id: Int32
    var report: Pointer[Report, MutUntrackedOrigin]

    def __init__(out self, id: Int32, mut r: Report):
        self.id = id
        self.report = Pointer(to=r).unsafe_origin_cast[MutUntrackedOrigin]()

    def __init__(out self, *, copy: Self):
        self.id = copy.id
        self.report = copy.report

    def __eq__(self, other: Self) -> Bool:
        return self.id == other.id

    def __hash__[H: Hasher](self, mut hasher: H):
        self.id.__hash__(hasher)

    def __deinit__(deinit self):
        self.report[].order += "k" + String(self.id) + " "


def stepped(var map: OrderedMap[Key, Owner]) raises Failure:
    var at = makeblock(map^)
    var steps = Releases(addressof(at[]), 1)
    while True:
        if steps.step == 1:
            stepmap(at[], steps, 2)
        else:
            try:
                takefrom(placeat[Owner](steps.at)).release()
            except failure:
                steps.fail(failure^)
        if not steps.advance():
            break
    freeblock(at)
    steps.finish()


def clearowners(mut r: Report, bystep: Bool) raises Failure:
    var map = OrderedMap[Key, Owner]()
    map.reserve(32)
    var capacity = map.hashes.capacity()
    var slots = len(map.table)
    try:
        for i in range(1, 5):
            putplanned(map, Key(Int32(i), r), Owner(Int32(i), r))
        takeoption(map.take(Key(2, r))).release()
        r.ordered("k2 k2 2 ")
        try:
            if bystep:
                stepped(drainmap(map))
            else:
                clearmap(map)
            r.same(True, False)
        except failure:
            r.text(failure.text, "three")
        r.ordered("4 k4 3 k3 1 k1 ")
        r.same(map.count(), 0)
        r.same(map.hashes.capacity(), capacity)
        r.same(len(map.table), slots)
        for i in range(4, 36):
            putplanned(map, Key(Int32(i), r), Owner(Int32(i), r))
        r.same(map.hashes.capacity(), capacity)
        r.same(len(map.table), slots)
        stepped(drainmap(map))
        r.same(map.keys.capacity(), capacity)
        r.same(map.values.capacity(), capacity)
        r.same(len(map.table), slots)
        r.order = String("")
    finally:
        releasemap(map^)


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
        clearowners(r, False); clearowners(r, True); clearitems(r)
        places(r); lists(r); failedreleases(r); maps(r); collisions(r); refill(r); positions(r); texts(r); unknowns(r); blocks(r)
    except failure:
        print("failed", failure.text, failure.place)
        r.wrong += 1
    print(r.checks, "checks of values,", r.wrong, "wrong")
    if r.wrong > 0: exit(1)
