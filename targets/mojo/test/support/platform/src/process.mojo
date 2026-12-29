# The functions that process.ts declares.
from std.pathlib import cwd
from std.sys import argv, exit, stderr, stdout


def words() -> List[String]:
    """The program twice, because Node has itself and the script in front of what is given."""
    var result: List[String] = [String(argv()[0])]
    for word in argv():
        result.append(String(word))
    return result^


def folder() raises -> String:
    return String(cwd())


def put(error: Bool, text: String):
    print(text, end="", file=stderr if error else stdout, flush=True)


def end(code: Int32) -> Never:
    exit(code)
