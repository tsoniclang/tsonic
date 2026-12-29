from std import os
from std.io import IOError


def create_directory(path: String, mode: UInt32) raises IOError:
    os.mkdir(path, Int(mode))


def remove_file(path: String) raises IOError:
    os.unlink(path)


def remove_folder(path: String) raises IOError:
    os.rmdir(path)


def create_link(target: String, path: String, symbolic: Bool) raises IOError:
    if symbolic:
        os.symlink(target, path)
    else:
        os.link(target, path)
