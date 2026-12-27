# `RegExp`, `Match` and their operations: part 19 of the specification. Places are bytes of UTF-8.

from std.builtin.globals import global_constant
from std.memory import ArcPointer

from .fault import Failure, missinggroup
from .pattern_search import Range, Table, after, findmatch
from .pattern_steps import headergroups, headernames, patternsteps
from .place import Read
from .position import Position, ownplace, partbetween


struct RegExp(Copyable):
    """The table with the steps. The one of a literal is in static memory, and nobody owns it."""

    var table: Pointer[Int32, ImmStaticOrigin]
    var owner: Optional[ArcPointer[List[Int32]]]

    def __init__(out self, table: Pointer[Int32, ImmStaticOrigin]):
        self.table = table
        self.owner = None

    def __init__(out self, var steps: List[Int32]):
        var owner = ArcPointer(steps^)
        # The retained owner keeps the nonempty step table stable.
        self.table = Pointer(to=owner[].unsafe_get(0)).unsafe_mut_cast[False]().unsafe_origin_cast[ImmStaticOrigin]()
        self.owner = owner^

    @always_inline
    def code(self) -> Table:
        # The search borrows the table only while its pattern lives.
        return self.table.unsafe_origin_cast[Read]()


def fixedsteps[source: StaticString, flags: StaticString, count: Int]() -> Array[Int32, count]:
    var steps = patternsteps(String(source), String(flags))
    var result = Array[Int32, count](fill=0)
    for i in range(count):
        result[i] = steps[i]
    return result^


def literalpattern[source: StaticString, flags: StaticString]() -> RegExp:
    """A pattern of the source. Its table is computed while the program is built."""
    comptime count = len(patternsteps(String(source), String(flags)))
    comptime table = fixedsteps[source, flags, count]()
    ref rows = global_constant[table]()
    return RegExp(Pointer(to=rows[0]))


struct Match(Copyable):
    """A match in a text, which it keeps."""

    var text: String
    var start: Int
    var end: Int
    # Start and end of each group in bytes, or -1, and behind them the registers of the search. No block if the pattern has none.
    var groups: List[Int32]
    var pattern: RegExp

    def __init__(out self, text: String, range: Range, var groups: List[Int32], pattern: RegExp):
        self.text = text
        self.start = range.start
        self.end = range.end
        self.groups = groups^
        self.pattern = pattern.copy()

    def group(self, number: UInt32, place: StaticString) raises Failure -> Range:
        """The range of a group. It begins at -1 if the group took no part."""
        if number == 0:
            return Range(self.start, self.end)
        # The fixed header includes the group count.
        if number > UInt32(self.pattern.table[unsafe_offset=headergroups]):
            raise missinggroup(place)
        var at = Int(number) * 2 - 2
        return Range(Int(self.groups[at]), Int(self.groups[at + 1]))

    def named(self, name: String, place: StaticString) raises Failure -> Range:
        var table = self.pattern.table
        # The compiled name table stores each length before its codes.
        var at = Int(table[unsafe_offset=headernames])
        for _ in range(Int(table[unsafe_offset=at])):
            var number = Int(table[unsafe_offset=at + 1])
            var size = Int(table[unsafe_offset=at + 2])
            if samename(table.unsafe_offset(at + 3), size, name):
                return self.group(UInt32(number), place)
            at += size + 2
        raise missinggroup(place)


def samename(codes: Pointer[Int32, ImmStaticOrigin], size: Int, name: String) -> Bool:
    var count = 0
    for part in name.codepoints():
        # The stored name length bounds each code comparison.
        if count == size or codes[unsafe_offset=count] != Int32(part.to_u32()):
            return False
        count += 1
    return count == size


@always_inline
def searched(pattern: RegExp, text: String, start: Int, mut groups: List[Int32]) -> Range:
    return findmatch(pattern.code(), text.as_bytes(), start, groups)


def beyond(text: String, found: Range) -> Int:
    """Where the next search begins. Behind an empty match it is one character further."""
    if found.end != found.start:
        return found.end
    var next = after(text.as_bytes(), found.end).at
    return next if next >= 0 else found.end + 1


def matched(pattern: RegExp, text: String, start: Int) -> Optional[Match]:
    var groups = List[Int32]()
    var found = searched(pattern, text, start, groups)
    if found.start < 0:
        return None
    return Match(text, found, groups^, pattern)


def testpattern(pattern: RegExp, text: String) -> Bool:
    var groups = List[Int32]()
    return searched(pattern, text, 0, groups).start >= 0


def searchpattern(pattern: RegExp, text: String) -> Optional[Match]:
    return matched(pattern, text, 0)


def searchfrom(pattern: RegExp, text: String, start: Position, place: StaticString) raises Failure -> Optional[Match]:
    ownplace(text, start, place)
    return matched(pattern, text, start.at)


struct Rewriting(Movable):
    """A replacement in progress. The program gives the text for each match between `next` and `put`."""

    var text: String
    var pattern: RegExp
    var every: Bool
    var result: String
    var found: Optional[Match]
    # Up to where the text is in the result, and where the next search begins. -1 if there is none.
    var kept: Int
    var at: Int

    def __init__(out self, text: String, pattern: RegExp, every: Bool):
        self.text = text
        self.pattern = pattern.copy()
        self.every = every
        self.result = String()
        self.found = None
        self.kept = 0
        self.at = 0

    def next(mut self) -> Bool:
        """Whether there is another match."""
        if self.at < 0 or self.at > self.text.byte_length():
            return False
        self.found = matched(self.pattern, self.text, self.at)
        if not self.found:
            return False
        ref found = self.found.value()
        self.at = beyond(self.text, Range(found.start, found.end)) if self.every else -1
        return True

    def put(mut self, by: String):
        ref found = self.found.value()
        self.result += partbetween(self.text, self.kept, found.start)
        self.result += by
        self.kept = found.end

    def finish(deinit self) -> String:
        return self.result + partbetween(self.text, self.kept, self.text.byte_length())


def swapped(text: String, pattern: RegExp, by: String, every: Bool) -> String:
    var result = String()
    var groups = List[Int32]()
    var kept = 0
    var at = 0
    while at <= text.byte_length():
        var found = searched(pattern, text, at, groups)
        if found.start < 0:
            break
        result += partbetween(text, kept, found.start)
        result += by
        kept = found.end
        at = beyond(text, found)
        if not every:
            break
    return result + partbetween(text, kept, text.byte_length()) if at > 0 else text


def swapfirst(text: String, pattern: RegExp, by: String) -> String:
    return swapped(text, pattern, by, False)


def swapevery(text: String, pattern: RegExp, by: String) -> String:
    return swapped(text, pattern, by, True)


def dividetext(text: String, pattern: RegExp) -> List[String]:
    """The rules are those of `split` in the edition, without the groups."""
    var parts = List[String]()
    var groups = List[Int32]()
    var size = text.byte_length()
    if size == 0:
        if searched(pattern, text, 0, groups).start < 0:
            parts.append(text)
        return parts^
    var start = 0
    var at = 0
    while at < size:
        var found = searched(pattern, text, at, groups)
        if found.start < 0 or found.start >= size:
            break
        if found.end == start:
            at = beyond(text, found)
            continue
        parts.append(partbetween(text, start, found.start))
        start = found.end
        at = start
    parts.append(partbetween(text, start, size))
    return parts^


def matchtext(found: Match) -> String:
    return partbetween(found.text, found.start, found.end)


def matchstart(found: Match) -> Position:
    return Position(found.text, found.start)


def matchend(found: Match) -> Position:
    return Position(found.text, found.end)


def textof(found: Match, range: Range) -> Optional[String]:
    if range.start < 0:
        return None
    return partbetween(found.text, range.start, range.end)


def placeof(found: Match, range: Range, at: Int) -> Optional[Position]:
    if range.start < 0:
        return None
    return Position(found.text, at)


def grouptext(found: Match, number: UInt32, place: StaticString) raises Failure -> Optional[String]:
    return textof(found, found.group(number, place))


def groupstart(found: Match, number: UInt32, place: StaticString) raises Failure -> Optional[Position]:
    var range = found.group(number, place)
    return placeof(found, range, range.start)


def groupend(found: Match, number: UInt32, place: StaticString) raises Failure -> Optional[Position]:
    var range = found.group(number, place)
    return placeof(found, range, range.end)


def namedtext(found: Match, name: String, place: StaticString) raises Failure -> Optional[String]:
    return textof(found, found.named(name, place))


def namedstart(found: Match, name: String, place: StaticString) raises Failure -> Optional[Position]:
    var range = found.named(name, place)
    return placeof(found, range, range.start)


def namedend(found: Match, name: String, place: StaticString) raises Failure -> Optional[Position]:
    var range = found.named(name, place)
    return placeof(found, range, range.end)
