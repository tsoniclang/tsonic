# The private files of either command live beside the directory of its executable.
from std.ffi import external_call
from std.sys import CompilationTarget
from std.os.path import dirname, join, realpath
from std.pathlib import Path


def executable() raises -> String:
    comptime if CompilationTarget.is_linux():
        return realpath("/proc/self/exe")
    else:
        var size: UInt32 = 0
        var first: UInt8 = 0
        _ = external_call["_NSGetExecutablePath", Int32](Pointer(to=first), Pointer(to=size))
        var path = List[UInt8]()
        # The first call reports the buffer size required by the executable path.
        path.resize(unsafe_uninit_length=Int(size))
        if size == 0 or external_call["_NSGetExecutablePath", Int32](path.unsafe_ptr(), Pointer(to=size)) != 0:
            raise Error("Cannot locate the executable")
        path.shrink(len(path) - 1)
        return realpath(String(StringSpan(from_utf8=Span(path))))


def directory(command: String, name: String) raises -> String:
    return join(dirname(dirname(executable())), "share", command, name)


def versionof(command: String) raises -> String:
    return String(command, " ", Path(directory(command, "version")).read_text().strip())
