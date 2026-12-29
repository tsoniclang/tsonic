# What `tool.ts` declares, for the finished command. Its files are `share/tsonic-mojo` beside the folder of the program: `version`, and
# `mojo` with the runtime.
from std.os import listdir
from std.os.path import exists, isdir, join
from std.pathlib import Path
from std.subprocess import run
from std.tempfile import TemporaryDirectory

from .digest import Digest
from .installation import directory, versionof

comptime environment = ".pixi/envs/default"


def program() raises -> String:
    return versionof("tsonic-mojo")


def runtime() raises -> String:
    return directory("tsonic-mojo", "mojo")


struct Printed(Movable):
    var code: String
    var output: String
    var errors: String

    def __init__(out self, code: String, var output: String, var errors: String):
        self.code = code
        self.output = output^
        self.errors = errors^


def quoted(word: String) -> String:
    return String("'", word.replace("'", "'\\''"), "'")


def mojo(folder: String, words: List[String]) raises -> Printed:
    var path = join(folder, environment, "bin/mojo")
    var line = quoted(path if exists(path) else String("mojo"))
    for word in words:
        line += String(" ", quoted(word))
    var printed = Printed("", "", "")
    with TemporaryDirectory() as made:
        var output = join(made, "output")
        var errors = join(made, "errors")
        var code = run(String("cd ", quoted(folder), " && ", line, " >", quoted(output), " 2>", quoted(errors), "; echo $?"))
        printed = Printed(String(code.strip()), Path(output).read_text(), Path(errors).read_text())
    return printed^


# The first three numbers with points between them, or an empty text.
def firstversion(text: String) -> String:
    for word in text.split():
        var parts = word.split(".")
        if len(parts) >= 3 and parts[0].is_ascii_digit() and parts[1].is_ascii_digit():
            return String(word)
    return ""


def version(folder: String) raises -> String:
    var printed = mojo(folder, ["--version"])
    return firstversion(printed.output) if printed.code == "0" else String("")


def searched(folder: String) raises -> List[String]:
    var path = join(folder, environment, "lib/mojo")
    if exists(path):
        return [path]
    return []


def documentation(folder: String, path: String, beside: String) raises -> String:
    var words: List[String] = ["doc"]
    if beside.byte_length() > 0:
        words.append("-I")
        words.append(beside)
    words.append(path)
    var printed = mojo(folder, words)
    if printed.code != "0":
        raise Error(printed.errors.strip())
    return printed.output


# Adds the name and the content of each file, in the order of the names in each folder.
def add(mut digest: Digest, path: String, name: String) raises:
    if isdir(path):
        var names = listdir(path)
        sort(names)
        for next in names:
            add(digest, join(path, next), String(name, "/", next))
        return
    digest.update(name.as_bytes())
    digest.update([0])
    digest.update(Path(path).read_bytes())
    digest.update([0])


def contentOf(path: String) raises -> String:
    var digest = Digest()
    add(digest, path, "")
    return digest.finish()
