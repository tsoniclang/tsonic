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

pub fn run_task(entry: impl Future<Output = Result<(), Failure>>) -> ExitCode {
    plain(|| crate::turns::drive(entry))
}

pub fn enter<T>(entry: impl FnOnce() -> Result<T, Failure>) -> Result<T, Failure> {
    crate::turns::drive(async move { entry() })
}

pub fn run(entry: impl FnOnce() -> Result<(), Failure>) -> ExitCode {
    plain(|| enter(entry))
}
