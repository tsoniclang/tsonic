#![forbid(unsafe_code)]

use crate::Failure;
use std::io::{self, Write};
use std::process::ExitCode;

pub fn plain(entry: impl FnOnce() -> Result<(), Failure>) -> ExitCode {
    match entry() {
        Ok(()) => ExitCode::SUCCESS,
        Err(failure) => {
            let _ = writeln!(io::stderr().lock(), "{failure}");
            ExitCode::FAILURE
        }
    }
}

// Checked ends return their failure. Only a native Drop without an observer
// can arrive here, and it has no executor or continuation to report to.
pub(crate) fn unhandled(error: Failure) {
    let _ = writeln!(io::stderr().lock(), "{error}");
    std::process::abort();
}
