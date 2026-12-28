# Filesystem differences

## Moving an entry

For a file, C# uses [File.Move with overwrite](https://learn.microsoft.com/en-us/dotnet/api/system.io.file.move?view=net-11.0). A move across volumes can copy the file and then remove the source. It is not atomic. In particular, a file in use can leave a copy at the source. Do not assume that a failure leaves the destination untouched.

For a directory, C# uses [Directory.Move](https://learn.microsoft.com/en-us/dotnet/api/system.io.directory.move?view=net-11.0). It refuses a destination directory that already exists, even when empty. It also refuses a move across volumes. The source can change between [Directory.Exists](https://learn.microsoft.com/en-us/dotnet/api/system.io.directory.exists?view=net-11.0) and the move. The selected operation determines the outcome.

On Linux and macOS, [Rust rename](https://doc.rust-lang.org/std/fs/fn.rename.html) can replace an empty directory with another directory. It fails across mount points. The proposed Mojo binding has the same behavior and requires an approved host entry.
