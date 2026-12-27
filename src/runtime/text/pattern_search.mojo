# The search of a pattern in a text: the steps of `pattern_steps` on the bytes of UTF-8, with a list of the open ways.

from std.os import abort

from .pattern_steps import (
    endless, flagfolds, flaglines, headerflags, headerregisters, headersize, lineend, stepall, stepany, stepback, stepbegin, stepboundary,
    stepcharacter, stepend, stepfinish, stepfork, stephead, stepjump, steplook, steplooked, stepreference, steprun, stepsave, stepset, stepstart,
    steptail, wordcode,
)
from .place import Read
from .unicode import codeat, foldcode, sets, within

comptime Table = Pointer[Int32, Read]


struct Character(ImplicitlyCopyable, RegisterPassable):
    """A character and the place behind it, in the direction of the search. The place is -1 at the end of the text."""

    var code: UInt32
    var at: Int

    @always_inline
    def __init__(out self, code: UInt32, at: Int):
        self.code = code
        self.at = at


@always_inline
def after(text: Span[UInt8, _], at: Int) -> Character:
    if at >= len(text):
        return Character(0, -1)
    # A valid leading byte determines the remaining UTF-8 width.
    var first = UInt32(text.unsafe_get(at))
    if first < 0x80:
        return Character(first, at + 1)
    var second = UInt32(text.unsafe_get(at + 1)) & 0x3F
    if first < 0xE0:
        return Character((first & 0x1F) << 6 | second, at + 2)
    var third = UInt32(text.unsafe_get(at + 2)) & 0x3F
    if first < 0xF0:
        return Character((first & 0x0F) << 12 | second << 6 | third, at + 3)
    return Character((first & 0x07) << 18 | second << 12 | third << 6 | UInt32(text.unsafe_get(at + 3)) & 0x3F, at + 4)


@always_inline
def before(text: Span[UInt8, _], at: Int) -> Character:
    if at == 0:
        return Character(0, -1)
    var start = at - 1
    # The preceding character starts before this nonzero boundary.
    while text.unsafe_get(start) & 0xC0 == 0x80:
        start -= 1
    return Character(after(text, start).code, start)


def member(table: Table, code: UInt32) -> Bool:
    """Whether the set has the character, which is folded already. `table` begins at the step."""
    if code < 128:
        # The set header supplies the bitmap and range count.
        return UInt32(table[unsafe_offset=Int(code // 32) + 2]) >> (code % 32) & 1 != 0
    var negated = table[unsafe_offset=6] != 0
    var count = Int(table[unsafe_offset=7])
    var low = 0
    var high = count
    while low < high:
        var middle = (low + high) // 2
        if UInt32(table[unsafe_offset=8 + middle * 2]) <= code:
            low = middle + 1
        else:
            high = middle
    if low > 0 and code <= UInt32(table[unsafe_offset=7 + low * 2]):
        return not negated
    var at = 8 + count * 2
    for i in range(Int(table[unsafe_offset=at])):
        var row = at + 1 + i * 3
        if within(sets, code, Int(table[unsafe_offset=row + 1]) * 6, Int(table[unsafe_offset=row + 2])) != (table[unsafe_offset=row] != 0):
            return not negated
    return negated


@always_inline
def taken(table: Table, text: Span[UInt8, _], at: Int, folds: Bool) -> Int:
    """The place behind the character that the step takes, or -1."""
    # The opcode determines the width and operands of this step.
    var kind = table[unsafe_offset=0]
    var back = kind > stepback
    var found = before(text, at) if back else after(text, at)
    if found.at < 0:
        return -1
    if back:
        kind -= stepback
    if kind == stepall:
        return found.at
    if kind == stepany:
        return -1 if lineend(found.code) else found.at
    var code = foldcode(found.code) if folds else found.code
    if kind == stepcharacter:
        return found.at if code == UInt32(table[unsafe_offset=1]) else -1
    return found.at if member(table, code) else -1


struct Way(ImplicitlyCopyable, RegisterPassable):
    """An open way, or the previous value of a register."""

    # The step where it goes on, or -1 minus the number of a register.
    var step: Int32
    # The place in the text, or the value.
    var at: Int32
    # For a run that can give characters back: the place that it must keep. Otherwise -1.
    var low: Int32

    @always_inline
    def __init__(out self, step: Int32, at: Int32, low: Int32):
        self.step = step
        self.at = at
        self.low = low


struct Search(Movable):
    var registers: List[Int32]
    var ways: List[Way]
    # Where the way goes on.
    var step: Int
    var at: Int

    def __init__(out self, registers: Int):
        self.registers = List[Int32](length=registers, fill=-1)
        self.ways = List[Way]()
        self.step = headersize
        self.at = 0

    @always_inline
    def set(mut self, register: Int, value: Int32):
        # The compiler reserves this register and backtracking saves its prior value.
        self.ways.append(Way(-1 - Int32(register), self.registers.unsafe_get(register), -1))
        self.registers.unsafe_get(register) = value

    def back(mut self, text: Span[UInt8, _]) -> Bool:
        """Goes back to the last open way. False if there is none."""
        while len(self.ways) > 0:
            var way = self.ways.pop()
            if way.step < 0:
                # Negative saved steps encode previously written register indices.
                self.registers.unsafe_get(-1 - Int(way.step)) = way.at
                continue
            self.step = Int(way.step)
            self.at = Int(way.at)
            if way.low >= 0:
                self.at = before(text, self.at).at
                if self.at > Int(way.low):
                    self.ways.append(Way(way.step, Int32(self.at), way.low))
            return True
        return False

    def run(mut self, table: Table, text: Span[UInt8, _], folds: Bool) -> Bool:
        """A repetition of one step that takes a character, as often as possible."""
        # The repeat instruction reserves the two adjacent counters.
        var least = Int(table[unsafe_offset=1])
        var most = Int(table[unsafe_offset=2])
        var one = table.unsafe_offset(4)
        var count = 0
        var low = self.at
        while count != most:
            var next = taken(one, text, self.at, folds)
            if next < 0:
                break
            self.at = next
            count += 1
            if count == least:
                low = next
        if count < least:
            return False
        self.step += Int(table[unsafe_offset=3])
        if self.at > low:
            self.ways.append(Way(Int32(self.step), Int32(self.at), Int32(low)))
        return True

    def head(mut self, table: Table):
        """Another round of a repetition, or its end."""
        # The compiled loop head supplies both targets and its register.
        var register = Int(table[unsafe_offset=1])
        var count = self.registers.unsafe_get(register)
        var behind = self.step + Int(table[unsafe_offset=7])
        if count == table[unsafe_offset=3]:
            self.step = behind
            return
        if count >= table[unsafe_offset=2]:
            if table[unsafe_offset=4] != 0:
                # A lazy one ends first. The round begins at a step of its own, because it changes registers.
                if self.registers.unsafe_get(register + 1) != -2:
                    self.set(register + 1, -2)
                    self.ways.append(Way(Int32(self.step), Int32(self.at), -1))
                    self.set(register + 1, -1)
                    self.step = behind
                    return
            else:
                self.ways.append(Way(Int32(behind), Int32(self.at), -1))
        self.set(register, count + 1)
        self.set(register + 1, Int32(self.at))
        for group in range(Int(table[unsafe_offset=5]), Int(table[unsafe_offset=6])):
            if self.registers.unsafe_get(group) != -1:
                self.set(group, -1)
        self.step += 8

    def tail(mut self, table: Table) -> Bool:
        """The end of a round. One that took nothing and was not needed fails."""
        # The matching head reserves the counter pair used by this tail.
        var register = Int(table[unsafe_offset=1])
        if self.registers.unsafe_get(register) > table[unsafe_offset=2] and self.registers.unsafe_get(register + 1) == Int32(self.at):
            return False
        self.step += Int(table[unsafe_offset=3])
        return True

    def reference(mut self, table: Table, text: Span[UInt8, _], folds: Bool) -> Bool:
        """The text of a group once more. A group that took no part matches nothing."""
        # A capture reserves adjacent start and end registers.
        var register = Int(table[unsafe_offset=1])
        var start = Int(self.registers.unsafe_get(register))
        var end = Int(self.registers.unsafe_get(register + 1))
        var back = table[unsafe_offset=2] != 0
        self.step += 3
        if start < 0 or end < 0:
            return True
        while start < end:
            var wanted = before(text, end) if back else after(text, start)
            var found = before(text, self.at) if back else after(text, self.at)
            if found.at < 0:
                return False
            if wanted.code != found.code and (not folds or foldcode(wanted.code) != foldcode(found.code)):
                return False
            self.at = found.at
            if back:
                end = wanted.at
            else:
                start = wanted.at
        return True

    def look(mut self, table: Table):
        """Notes where it begins. A negative one leaves the way that goes on if nothing matches."""
        # A look reserves both the saved height and the input offset.
        var register = Int(table[unsafe_offset=1])
        if table[unsafe_offset=2] != 0:
            self.ways.append(Way(Int32(self.step + Int(table[unsafe_offset=3])), Int32(self.at), -1))
        self.registers.unsafe_get(register) = Int32(len(self.ways))
        self.registers.unsafe_get(register + 1) = Int32(self.at)
        self.step += 4

    def looked(mut self, table: Table) -> Bool:
        """The inside of a look has matched."""
        # The saved height bounds compaction and paired registers restore the cursor.
        var register = Int(table[unsafe_offset=1])
        var height = Int(self.registers.unsafe_get(register))
        if table[unsafe_offset=2] != 0:
            # All that it changed goes back, and the way that would go on is given up.
            while len(self.ways) >= height:
                var way = self.ways.pop()
                if way.step < 0:
                    self.registers.unsafe_get(-1 - Int(way.step)) = way.at
            return False
        var kept = height
        for i in range(height, len(self.ways)):
            var way = self.ways.unsafe_get(i)
            if way.step < 0:
                self.ways.unsafe_get(kept) = way
                kept += 1
        self.ways.shrink(kept)
        self.at = Int(self.registers.unsafe_get(register + 1))
        self.step += 3
        return True

    def matches(mut self, code: Table, text: Span[UInt8, _], start: Int) -> Bool:
        """Whether a match begins at this place. If so, it ends at `at`."""
        # Each compiled opcode fixes its operand width and legal jump destinations.
        var flags = code[unsafe_offset=headerflags]
        var folds = flags & flagfolds != 0
        self.step = headersize
        self.at = start
        while True:
            var table = code.unsafe_offset(self.step)
            var kind = table[unsafe_offset=0]
            var right = True
            if kind < stepend:
                var next = taken(table, text, self.at, folds)
                right = next >= 0
                self.at = next
                self.step += 2 if kind & 7 == stepcharacter else Int(table[unsafe_offset=1]) if kind & 7 == stepset else 1
            elif kind == steprun:
                right = self.run(table, text, folds)
            elif kind == stepsave:
                self.set(Int(table[unsafe_offset=1]), Int32(self.at))
                self.step += 2
            elif kind == stepfork:
                self.ways.append(Way(Int32(self.step + Int(table[unsafe_offset=1])), Int32(self.at), -1))
                self.step += 2
            elif kind == stepjump:
                self.step += Int(table[unsafe_offset=1])
            elif kind == stepbegin:
                self.set(Int(table[unsafe_offset=1]), 0)
                self.set(Int(table[unsafe_offset=1]) + 1, -1)
                self.step += 2
            elif kind == stephead:
                self.head(table)
            elif kind == steptail:
                right = self.tail(table)
            elif kind == stepend:
                return True
            elif kind == stepstart:
                right = self.at == 0 or (flags & flaglines != 0 and lineend(before(text, self.at).code))
                self.step += 1
            elif kind == stepfinish:
                right = self.at == len(text) or (flags & flaglines != 0 and lineend(after(text, self.at).code))
                self.step += 1
            elif kind == stepboundary:
                var left = self.at > 0 and wordcode(before(text, self.at).code, folds)
                var here = self.at < len(text) and wordcode(after(text, self.at).code, folds)
                right = (left != here) == (table[unsafe_offset=1] == 0)
                self.step += 2
            elif kind == stepreference:
                right = self.reference(table, text, folds)
            elif kind == steplook:
                self.look(table)
            else:
                right = self.looked(table)
            if not right and not self.back(text):
                return False


struct Range(ImplicitlyCopyable, RegisterPassable):
    """Where a match is, in bytes. The start is -1 if there is none."""

    var start: Int
    var end: Int

    @always_inline
    def __init__(out self, start: Int, end: Int):
        self.start = start
        self.end = end


def checklength(size: Int):
    """Positions saved for backtracking and captures must fit in a signed 32-bit offset."""
    if size >= 1 << 31:
        abort("A pattern search accepts at most 2147483647 bytes of text")


def findmatch(code: Table, text: Span[UInt8, _], start: Int, mut groups: List[Int32]) -> Range:
    """The first match from this place on. `groups` gets start and end of each group in bytes, or -1."""
    checklength(len(text))
    # The header gives the register count and the byte scan stops at the input length.
    var search = Search(Int(code[unsafe_offset=headerregisters]))
    var first = -1
    if code[unsafe_offset=headersize] == stepcharacter and code[unsafe_offset=headerflags] & flagfolds == 0:
        first = Int(leading(UInt32(code[unsafe_offset=headersize + 1])))
    var fixed = code[unsafe_offset=headersize] == stepstart and code[unsafe_offset=headerflags] & flaglines == 0
    var at = start
    while at <= len(text):
        if first >= 0:
            while at < len(text) and Int(text.unsafe_get(at)) != first:
                at += 1
        if search.matches(code, text, at):
            swap(groups, search.registers)
            return Range(at, search.at)
        if at == len(text) or fixed:
            break
        at = after(text, at).at
    return Range(-1, -1)


def leading(code: UInt32) -> UInt32:
    """The first byte of the character."""
    if code < 0x80:
        return code
    if code < 0x800:
        return 0xC0 | code >> 6
    return 0xE0 | code >> 12 if code < 0x10000 else 0xF0 | code >> 18
