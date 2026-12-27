# From the text of a pattern to the table that `pattern_search` reads: a header, the steps, the names of the groups.
# The pattern is right: the reader of the shared compiler has seen it. For a literal this runs while the program is built.

from .unicode import PropertySet, codeat, foldcode, folding, propertyset, sets, within

# The header.
comptime headergroups = 0
comptime headerregisters = 1
comptime headerflags = 2
comptime headernames = 3
comptime headersize = 4

comptime flagfolds = Int32(1)
comptime flaglines = Int32(2)
comptime flagall = Int32(4)

# The kinds of steps, each with the numbers behind it. A distance counts from the place of its step. The kinds up to `stepset` take a
# character, and `stepback` is added to them if they go backwards.
comptime stepcharacter = Int32(1)  # code
comptime stepany = Int32(2)  # every character except the ends of lines
comptime stepall = Int32(3)
comptime stepset = Int32(4)  # size, 4 words for ASCII, negated, count of ranges, ranges, count of properties, (kind of answer, start, count)
comptime stepback = Int32(8)
comptime stepend = Int32(16)
comptime stepsave = Int32(17)  # register
comptime stepfork = Int32(18)  # distance of the second way
comptime stepjump = Int32(19)  # distance
comptime steprun = Int32(20)  # least, most, size with the step that is repeated
comptime stepbegin = Int32(21)  # register
comptime stephead = Int32(22)  # register, least, most, lazy, first and last register of the groups inside, distance behind the end
comptime steptail = Int32(23)  # register, least, distance back to the head
comptime stepreference = Int32(24)  # register of the group, 1 for backwards
comptime stepstart = Int32(25)
comptime stepfinish = Int32(26)
comptime stepboundary = Int32(27)  # 1 for `\B`
comptime steplook = Int32(28)  # register, 1 for a negative one, distance behind the end
comptime steplooked = Int32(29)  # register, 1 for a negative one

comptime endless = Int32(-1)
comptime Steps = List[Int32]


def lineend(code: UInt32) -> Bool:
    return code == 10 or code == 13 or code == 0x2028 or code == 0x2029


def wordcode(code: UInt32, folds: Bool) -> Bool:
    """`\\w`. With `i` it has the two characters whose folded form is a letter of ASCII."""
    if code < 128:
        return 48 <= code <= 57 or 65 <= code <= 90 or 97 <= code <= 122 or code == 95
    return folds and (code == 0x17F or code == 0x212A)


struct PropertyRow(ImplicitlyCopyable, RegisterPassable):
    var set: PropertySet
    var negated: Bool

    def __init__(out self, set: PropertySet, negated: Bool):
        self.set = set
        self.negated = negated


struct CharacterSet(Movable):
    """The members of a set while it is read."""

    # First and last character, sorted and apart from each other.
    var ranges: List[UInt32]
    var properties: List[PropertyRow]

    def __init__(out self):
        self.ranges = List[UInt32]()
        self.properties = List[PropertyRow]()

    def add(mut self, first: UInt32, last: UInt32):
        """Joins the range with those that it touches."""
        var low = first
        var high = last
        var before = List[UInt32]()
        var behind = List[UInt32]()
        for i in range(0, len(self.ranges), 2):
            var start = self.ranges[i]
            var end = self.ranges[i + 1]
            if end + 1 < low:
                before.append(start)
                before.append(end)
            elif start > high + 1:
                behind.append(start)
                behind.append(end)
            else:
                low = min(low, start)
                high = max(high, end)
        before.append(low)
        before.append(high)
        for i in range(len(behind)):
            before.append(behind[i])
        self.ranges = before^

    def without(mut self, others: List[UInt32]):
        """Adds everything that is not in these sorted ranges."""
        var next = UInt32(0)
        for i in range(0, len(others), 2):
            if others[i] > next:
                self.add(next, others[i] - 1)
            next = others[i + 1] + 1
        if next <= 0x10FFFF:
            self.add(next, 0x10FFFF)

    def has(self, code: UInt32) -> Bool:
        for i in range(0, len(self.ranges), 2):
            if self.ranges[i] <= code <= self.ranges[i + 1]:
                return True
        for i in range(len(self.properties)):
            if self.properties[i].set.has(code) != self.properties[i].negated:
                return True
        return False

    def fold(mut self):
        """Adds the folded form of each member that has another one."""
        var found = List[UInt32]()
        for row in range(0, folding.byte_length(), 6):
            var code = codeat(folding, row)
            var to = codeat(folding, row + 3)
            if code != to and self.has(code) and not self.has(to):
                found.append(to)
        for i in range(len(found)):
            self.add(found[i], found[i])

    def write(mut self, negated: Bool, folds: Bool, back: Bool) -> Steps:
        if folds:
            self.fold()
        var words: List[UInt32] = [0, 0, 0, 0]
        for code in range(128):
            var wanted = foldcode(UInt32(code)) if folds else UInt32(code)
            if self.has(wanted) != negated:
                words[code // 32] |= UInt32(1) << UInt32(code % 32)
        var result: Steps = [stepset + stepback if back else stepset, 0]
        for i in range(4):
            result.append(Int32(words[i]))
        result.append(Int32(negated))
        result.append(Int32(len(self.ranges) // 2))
        for i in range(len(self.ranges)):
            result.append(Int32(self.ranges[i]))
        result.append(Int32(len(self.properties)))
        for i in range(len(self.properties)):
            result.append(Int32(self.properties[i].negated))
            result.append(Int32(self.properties[i].set.start))
            result.append(Int32(self.properties[i].set.count))
        result[1] = Int32(len(result))
        return result^


struct Repetition(ImplicitlyCopyable, RegisterPassable):
    var least: Int32
    var most: Int32
    var lazy: Bool

    def __init__(out self, least: Int32, most: Int32, lazy: Bool):
        self.least = least
        self.most = most
        self.lazy = lazy


def spaceranges() -> List[UInt32]:
    """`\\s`: the white space and the ends of lines of ECMAScript."""
    return [9, 13, 32, 32, 160, 160, 0x1680, 0x1680, 0x2000, 0x200A, 0x2028, 0x2029, 0x202F, 0x202F, 0x205F, 0x205F, 0x3000, 0x3000, 0xFEFF, 0xFEFF]


def wordranges(folds: Bool) -> List[UInt32]:
    if folds:
        return [48, 57, 65, 90, 95, 95, 97, 122, 0x17F, 0x17F, 0x212A, 0x212A]
    return [48, 57, 65, 90, 95, 95, 97, 122]


def hexdigit(code: UInt32) -> Int:
    """Its value, or -1."""
    if 48 <= code <= 57:
        return Int(code) - 48
    var letter = code | 32
    return Int(letter) - 87 if 97 <= letter <= 102 else -1


struct PatternWriter(Movable):
    """Reads the pattern once from left to right. A part gives its steps, and what is around it puts them into its own."""

    var codes: List[UInt32]
    var at: Int
    var flags: Int32
    # How many groups have begun, and how many registers behind those of the groups are in use.
    var groups: Int
    var registers: Int
    # The number of the group and the characters of each name, in the order of the pattern.
    var numbers: List[Int]
    var names: List[List[UInt32]]

    def __init__(out self, source: String, flags: String):
        self.codes = List[UInt32]()
        self.at = 0
        self.flags = 0
        self.groups = 0
        self.registers = 0
        self.numbers = List[Int]()
        self.names = List[List[UInt32]]()
        for part in source.codepoints():
            self.codes.append(part.to_u32())
        for part in flags.codepoints():
            var flag = part.to_u32()
            self.flags |= flagfolds if flag == 105 else flaglines if flag == 109 else flagall
        self.survey()

    def survey(mut self):
        """The names of all groups, because a reference can come before its group."""
        var set = False
        var count = 0
        var at = 0
        while at < len(self.codes):
            var code = self.codes[at]
            at += 1
            if code == 92:
                at += 1
            elif set or code == 91:
                set = code != 93
            elif code == 40:
                if self.code(at) != 63:
                    count += 1
                elif self.code(at + 1) == 60 and self.code(at + 2) != 61 and self.code(at + 2) != 33:
                    count += 1
                    self.at = at + 2
                    self.names.append(self.name())
                    self.numbers.append(count)
        self.registers = count * 2
        self.at = 0

    def code(self, at: Int) -> UInt32:
        return self.codes[at] if at < len(self.codes) else 0

    def folds(self) -> Bool:
        return self.flags & flagfolds != 0

    def next(mut self) -> UInt32:
        self.at += 1
        return self.codes[self.at - 1]

    def take(mut self, code: UInt32) -> Bool:
        if self.code(self.at) != code or self.at >= len(self.codes):
            return False
        self.at += 1
        return True

    def register(mut self, count: Int) -> Int32:
        self.registers += count
        return Int32(self.registers - count)

    def alternatives(mut self, back: Bool) -> Steps:
        """Up to the closing bracket or the end."""
        var ways = List[Steps]()
        ways.append(self.sequence(back))
        while self.take(124):
            ways.append(self.sequence(back))
        var result = ways.pop()
        while len(ways) > 0:
            var way = ways.pop()
            var steps: Steps = [stepfork, Int32(len(way) + 4)]
            steps.extend(Span(way))
            steps.append(stepjump)
            steps.append(Int32(len(result) + 2))
            steps.extend(Span(result))
            result = steps^
        return result^

    def sequence(mut self, back: Bool) -> Steps:
        var result = Steps()
        while self.at < len(self.codes) and self.code(self.at) != 124 and self.code(self.at) != 41:
            var first = self.groups
            var part = self.term(back)
            var again = self.repetition()
            if again:
                part = self.repeated(part^, again.value(), first)
            if back:
                part.extend(Span(result))
                result = part^
            else:
                result.extend(Span(part))
        return result^

    def term(mut self, back: Bool) -> Steps:
        var code = self.next()
        if code == 94:
            return [stepstart]
        if code == 36:
            return [stepfinish]
        if code == 40:
            return self.group(back)
        if code == 46:
            var kind = stepall if self.flags & flagall != 0 else stepany
            return [kind + stepback if back else kind]
        if code == 91:
            return self.set(back)
        return self.escape(back) if code == 92 else self.character(code, back)

    def character(self, code: UInt32, back: Bool) -> Steps:
        return [stepcharacter + stepback if back else stepcharacter, Int32(foldcode(code) if self.folds() else code)]

    def number(mut self) -> Int32:
        """A number of any length. A larger one than 2147483647 stands for this one."""
        var value = Int64(0)
        while 48 <= self.code(self.at) <= 57:
            value = min(value * 10 + Int64(self.next()) - 48, 2147483647)
        return Int32(value)

    def repetition(mut self) -> Optional[Repetition]:
        var least = Int32(0)
        var most = endless
        if self.take(43):
            least = 1
        elif self.take(63):
            most = 1
        elif self.take(123):
            least = self.number()
            most = least
            if self.take(44):
                most = endless if self.code(self.at) == 125 else self.number()
            self.at += 1
            if most == 2147483647:
                most = endless
        elif not self.take(42):
            return None
        return Repetition(least, most, self.take(63))

    def repeated(mut self, var body: Steps, again: Repetition, first: Int) -> Steps:
        if again.most == 0 or len(body) == 0:
            return Steps()
        if again.least == 1 and again.most == 1:
            return body^
        if body[0] <= stepset and not again.lazy and self.takesone(body):
            var run: Steps = [steprun, again.least, again.most, Int32(len(body) + 4)]
            run.extend(Span(body))
            return run^
        var register = self.register(2)
        var size = Int32(len(body))
        var result: Steps = [
            stepbegin, register, stephead, register, again.least, again.most, Int32(again.lazy), Int32(first * 2), Int32(self.groups * 2), size + 12,
        ]
        result.extend(Span(body))
        result.append(steptail)
        result.append(register)
        result.append(again.least)
        result.append(-(size + 8))
        return result^

    def takesone(self, body: Steps) -> Bool:
        """Whether this is one step that takes a character."""
        var kind = body[0]
        var size = 2 if kind == stepcharacter else Int(body[1]) if kind == stepset else 1
        return len(body) == size

    def group(mut self, back: Bool) -> Steps:
        if not self.take(63):
            return self.captured(back)
        if self.take(58):
            var inside = self.alternatives(back)
            self.at += 1
            return inside^
        if self.take(61):
            return self.look(False, False)
        if self.take(33):
            return self.look(True, False)
        self.at += 1
        if self.take(61):
            return self.look(False, True)
        if self.take(33):
            return self.look(True, True)
        _ = self.name()
        return self.captured(back)

    def captured(mut self, back: Bool) -> Steps:
        var register = Int32(self.groups * 2)
        self.groups += 1
        var inside = self.alternatives(back)
        self.at += 1
        var result: Steps = [stepsave, register + 1 if back else register]
        result.extend(Span(inside))
        result.append(stepsave)
        result.append(register if back else register + 1)
        return result^

    def look(mut self, negative: Bool, back: Bool) -> Steps:
        var register = self.register(2)
        var inside = self.alternatives(back)
        self.at += 1
        var kind = Int32(negative)
        var result: Steps = [steplook, register, kind, Int32(len(inside) + 7)]
        result.extend(Span(inside))
        result.append(steplooked)
        result.append(register)
        result.append(kind)
        return result^

    def name(mut self) -> List[UInt32]:
        """Up to the `>`, with its escapes read."""
        var result = List[UInt32]()
        while True:
            var code = self.next()
            if code == 62:
                return result^
            if code == 92:
                self.at += 1
                code = self.unicode()
            result.append(code)

    def escape(mut self, back: Bool) -> Steps:
        var code = self.next()
        if code == 98 or code == 66:
            return [stepboundary, Int32(code == 66)]
        if 49 <= code <= 57:
            self.at -= 1
            return self.reference(Int(self.number()), back)
        if code == 107:
            self.at += 1
            var name = self.name()
            for i in range(len(self.names)):
                if self.names[i] == name:
                    return self.reference(self.numbers[i], back)
        var members = CharacterSet()
        if self.several(members, code):
            return members.write(False, self.folds(), back)
        return self.character(self.single(code), back)

    def reference(self, group: Int, back: Bool) -> Steps:
        return [stepreference, Int32(group * 2 - 2), Int32(back)]

    def several(mut self, mut members: CharacterSet, code: UInt32) -> Bool:
        """An escape for several characters."""
        var lower = code | 32
        if lower == 112:
            self.at += 1
            members.properties.append(PropertyRow(self.property(), code == 80))
            return True
        if lower != 100 and lower != 115 and lower != 119:
            return False
        var ranges: List[UInt32] = [48, 57]
        if lower == 115:
            ranges = spaceranges()
        elif lower == 119:
            ranges = wordranges(self.folds())
        if code != lower:
            members.without(ranges)
            return True
        for i in range(0, len(ranges), 2):
            members.add(ranges[i], ranges[i + 1])
        return True

    def property(mut self) -> PropertySet:
        var name = self.word()
        if self.take(61):
            var value = self.word()
            self.at += 1
            var kind = 0 if name == "gc" or name == "General_Category" else 2 if name == "sc" or name == "Script" else 3
            return propertyset(kind, value).value()
        self.at += 1
        var category = propertyset(0, name)
        return category.value() if category else propertyset(1, name).value()

    def word(mut self) -> String:
        var result = String()
        while self.code(self.at) != 61 and self.code(self.at) != 125:
            result += chr(Int(self.next()))
        return result^

    def single(mut self, code: UInt32) -> UInt32:
        """An escape for one character, or the character itself."""
        if code == 116:
            return 9
        if code == 110:
            return 10
        if code == 118:
            return 11
        if code == 102:
            return 12
        if code == 114:
            return 13
        if code == 99:
            return self.next() % 32
        if code == 48:
            return 0
        if code == 120:
            return self.hexadecimal(2)
        return self.unicode() if code == 117 else code

    def hexadecimal(mut self, count: Int) -> UInt32:
        var value = UInt32(0)
        for _ in range(count):
            value = value * 16 + UInt32(hexdigit(self.next()))
        return value

    def unicode(mut self) -> UInt32:
        """Behind `\\u`. Two escapes for the halves of one character are that character."""
        if self.take(123):
            var value = UInt32(0)
            while not self.take(125):
                value = value * 16 + UInt32(hexdigit(self.next()))
            return value
        var high = self.hexadecimal(4)
        if high < 0xD800 or high > 0xDBFF or self.code(self.at) != 92 or self.code(self.at + 1) != 117:
            return high
        for i in range(2, 6):
            if hexdigit(self.code(self.at + i)) < 0:
                return high
        var before = self.at
        self.at += 2
        var low = self.hexadecimal(4)
        if 0xDC00 <= low <= 0xDFFF:
            return 0x10000 + (high - 0xD800) * 1024 + (low - 0xDC00)
        self.at = before
        return high

    def set(mut self, back: Bool) -> Steps:
        var negated = self.take(94)
        var members = CharacterSet()
        while True:
            var code = self.next()
            if code == 93:
                return members.write(negated, self.folds(), back)
            if code == 92:
                code = self.next()
                if self.several(members, code):
                    continue
                code = 8 if code == 98 else self.single(code)
            var last = code
            if self.code(self.at) == 45 and self.code(self.at + 1) != 93:
                self.at += 1
                last = self.next()
                if last == 92:
                    last = self.next()
                    last = 8 if last == 98 else self.single(last)
            members.add(code, last)


def patternsteps(source: String, flags: String) -> List[Int32]:
    var writer = PatternWriter(source, flags)
    var steps = writer.alternatives(False)
    var result: Steps = [Int32(writer.groups), Int32(writer.registers), writer.flags, Int32(headersize + len(steps) + 1)]
    result.extend(Span(steps))
    result.append(stepend)
    result.append(Int32(len(writer.names)))
    for i in range(len(writer.names)):
        result.append(Int32(writer.numbers[i]))
        result.append(Int32(len(writer.names[i])))
        for k in range(len(writer.names[i])):
            result.append(Int32(writer.names[i][k]))
    return result^
