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
