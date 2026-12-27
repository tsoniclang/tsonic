# The engine for patterns against what Node finds. `test/support/patterns.mjs` writes the rows.
from std.sys import argv, exit

from tsonic_runtime.pattern import RegExp, beyond, searched
from tsonic_runtime.pattern_steps import patternsteps
from tsonic_runtime.pattern_search import checklength


def everything(pattern: RegExp, text: String) -> String:
    var result = String()
    var groups = List[Int32]()
    var at = 0
    while at <= text.byte_length():
        var found = searched(pattern, text, at, groups)
        if found.start < 0:
            break
        if result.byte_length() > 0:
            result += ";"
        result += String(found.start, ":", found.end)
        for group in range(Int(pattern.table[unsafe_offset=0])):
            var there = groups[group * 2] >= 0
            result += String(",", groups[group * 2] if there else -1, ":", groups[group * 2 + 1] if there else -1)
        at = beyond(text, found)
    return result


def large() -> Int:
    """A text of 1,000,002 characters, whose groups need an entry for each round, and 256 groups inside each other."""
    var text = String("ab") * 500000 + "!c"
    var groups = List[Int32]()
    var wrong = 0
    if searched(RegExp(patternsteps("^(?:a|b)*!", "")), text, 0, groups).end != 1000001:
        wrong += 1
    if searched(RegExp(patternsteps("^(?:(a)|(b))*!c$", "")), text, 0, groups).end != 1000002:
        wrong += 1
    if searched(RegExp(patternsteps("^[ab]+c", "")), text, 0, groups).start != -1:
        wrong += 1
    var deep = String("(") * 256 + "a+" + String(")") * 256
    var found = searched(RegExp(patternsteps(deep, "")), String("baa"), 0, groups)
    if found.end != 3 or groups[511] != 3:
        wrong += 1
    if wrong > 0:
        print("wrong: large ones")
    return wrong


def main() raises:
    checklength((1 << 31) - 1)
    if argv()[1] == "too-long":
        checklength(1 << 31)
        return
    var rows = open(argv()[1], "r").read()
    var checks = 0
    var wrong = large()
    var before = String()
    var pattern = RegExp(patternsteps("", ""))
    for row in rows.split("\x02"):
        var fields = String(row).split("\x01")
        if len(fields) < 4:
            continue
        var name = String(fields[0], " ", fields[1])
        if name != before:
            pattern = RegExp(patternsteps(String(fields[0]), String(fields[1])))
            before = name
        var result = everything(pattern, String(fields[2]))
        checks += 1
        if result != fields[3]:
            wrong += 1
            if wrong < 20:
                print("wrong:", name, "in", String(fields[2]) if fields[2].byte_length() < 60 else String("a long text"), "gives", result, "and not", fields[3])
    print(checks, "checks")
    if wrong > 0:
        print(wrong, "wrong")
        exit(1)
