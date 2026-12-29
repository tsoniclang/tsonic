# Tsonic platform service

This package supplies `service:` to the C# and Mojo platform packages.
Both depend on the same version. Applications use the ordinary library
modules. They do not need to import this package or build Rust.

The generated `src` directory contains the checked readers and their
binding rules. The package settings name the matching system libraries
under `lib/linux` and `lib/macos`. Keep the readers, rules, settings and
libraries from a single package build together.
