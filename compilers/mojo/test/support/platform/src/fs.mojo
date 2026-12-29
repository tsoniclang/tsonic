# The functions that fs.ts declares, with the standard library of Mojo.
from std import os
from std.ffi import external_call


def mode(path: String, follow: Bool) raises -> UInt32:
    return UInt32(os.stat(path).st_mode if follow else os.lstat(path).st_mode)


def size(path: String) raises -> Int64:
    return Int64(os.stat(path).st_size)


def there(path: String) -> Bool:
    return os.path.exists(path)


def bytes(path: String) raises -> List[UInt8]:
    with open(path, "r") as file:
        return file.read_bytes()


def fill(path: String, content: Span[UInt8, _]) raises:
    with open(path, "w") as file:
        file.write_bytes(content)


def write(path: String, content: String) raises:
    fill(path, content.as_bytes())


def names(path: String) raises -> List[String]:
    return os.listdir(path)


def real(path: String) raises -> String:
    return os.path.realpath(path)


def make(path: String, parents: Bool) raises:
    if parents:
        os.makedirs(path, exist_ok=True)
    else:
        os.mkdir(path)


def replace(source: String, target: String) raises:
    var old = source + "\0"
    var new = target + "\0"
    if external_call["rename", Int32](old.unsafe_ptr(), new.unsafe_ptr()) != 0:
        raise Error("Cannot rename ", source, " to ", target)


def link(target: String, path: String) raises:
    os.symlink(target, path)


def remove(path: String) raises:
    if (Int(os.lstat(path).st_mode) & 0o170000) != 0o040000:
        return os.remove(path)
    for name in os.listdir(path):
        remove(os.path.join(path, name))
    os.rmdir(path)
