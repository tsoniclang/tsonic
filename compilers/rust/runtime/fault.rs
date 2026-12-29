#![forbid(unsafe_code)]

use crate::Text;
use std::{fmt, io, sync::Arc};

#[derive(Debug, Clone)]
pub enum NativeCode { Absent, Number(i32), Name(Text) }

#[derive(Debug, Clone)]
enum Cause { Io(Arc<io::Error>), Host(u32, NativeCode) }

#[derive(Debug, Clone)]
pub struct Report {
    message: Text,
    place: Text,
    cause: Option<Cause>,
}

impl Report {
    pub const fn new(message: Text, place: &'static str) -> Self {
        Self { message, place: Text::literal(place), cause: None }
    }
}

// Each expansion owns one immutable report. Flags belong to each throw.
#[macro_export]
macro_rules! literal_failure {
    ($message:expr, $place:expr) => {{
        static REPORT: $crate::fault::Report = $crate::fault::Report::new($message, $place);
        $crate::Failure::literal(&REPORT)
    }};
}

#[derive(Debug, Clone, Default)]
pub struct Flags {
    pub offered: bool,
}

// Keep the flags beside the tag so a failure still occupies two words.
#[derive(Debug, Clone)]
enum Source {
    Owned(Box<Report>, Flags),
    Literal(&'static Report, Flags),
}

#[derive(Debug, Clone)]
pub struct Failure(Source);

impl std::ops::Deref for Failure {
    type Target = Flags;

    fn deref(&self) -> &Flags {
        match &self.0 {
            Source::Owned(_, flags) | Source::Literal(_, flags) => flags,
        }
    }
}

impl std::ops::DerefMut for Failure {
    fn deref_mut(&mut self) -> &mut Flags {
        match &mut self.0 {
            Source::Owned(_, flags) | Source::Literal(_, flags) => flags,
        }
    }
}

impl Failure {
    #[cold]
    #[inline(never)]
    pub fn new(message: Text, place: &'static str) -> Self {
        Self(Source::Owned(Box::new(Report::new(message, place)), Flags::default()))
    }

    #[cold]
    pub fn from_io(error: io::Error, place: &'static str) -> Self {
        let mut report = Report::new(Text::from(error.to_string()), place);
        report.cause = Some(Cause::Io(Arc::new(error)));
        Self(Source::Owned(Box::new(report), Flags::default()))
    }

    pub fn from_host(kind: Option<u32>, code: NativeCode, message: Text, place: Text) -> Self {
        let report = Report { message, place, cause: kind.map(|k| Cause::Host(k, code)) };
        Self(Source::Owned(Box::new(report), Flags::default()))
    }

    pub fn io_cause(&self) -> Option<&io::Error> {
        match &self.report().cause { Some(Cause::Io(error)) => Some(error), _ => None }
    }

    pub fn host_cause(&self) -> Option<(u32, &NativeCode)> {
        match &self.report().cause { Some(Cause::Host(kind, code)) => Some((*kind, code)), _ => None }
    }

    #[inline]
    pub fn literal(report: &'static Report) -> Self {
        Self(Source::Literal(report, Flags::default()))
    }

    #[inline]
    fn report(&self) -> &Report {
        match &self.0 {
            Source::Owned(report, _) => report,
            Source::Literal(report, _) => report,
        }
    }

    #[inline]
    pub fn message(&self) -> Text { self.report().message.clone() }

    pub fn place(&self) -> &str { self.report().place.as_str() }
}

#[cfg(test)]
#[test]
fn literal_reports_share_only_the_site_and_message() {
    fn fail() -> Failure { literal_failure!(Text::literal("bad"), "line") }
    let mut a = fail();
    a.offered = true;
    let b = fail();
    assert!(std::ptr::eq(a.report(), b.report()));
    assert!(!b.offered);
    assert_eq!(b.to_string(), "Error: bad\n    at line");
    assert_eq!(b.to_string(), Failure::new(Text::from("bad"), "line").to_string());
    assert_eq!(b.place(), "line");
    assert_eq!(b.message(), Text::literal("bad"));
    assert_eq!(size_of::<Failure>(), 2 * size_of::<usize>());
    assert_eq!(size_of::<Result<i32, Failure>>(), 2 * size_of::<usize>());
}

impl fmt::Display for Failure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let report = self.report();
        write!(f, "Error: {}\n    at {}", report.message, report.place)
    }
}

impl std::error::Error for Failure {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        self.io_cause().map(|e| e as &(dyn std::error::Error + 'static))
    }
}

#[cold]
#[inline(never)]
pub fn from_native(error: impl fmt::Display, place: &'static str) -> Failure {
    Failure::new(Text::from(error.to_string().as_str()), place)
}

macro_rules! fault {
    ($name:ident, $text:literal) => {
        #[cold]
        #[inline(never)]
        pub fn $name(place: &'static str) -> Failure {
            Failure::new(Text::literal($text), place)
        }
    };
}

fault!(divisor, "Division by zero");
fault!(overflow, "The result does not fit the type");
fault!(shiftrange, "The shift count is out of range");
fault!(conversion, "The value does not fit the type");
fault!(bounds, "The index is out of range");
fault!(missingkey, "The key is not in the map");
fault!(foreignplace, "The position belongs to another text");
fault!(wrongorder, "The end is before the start");
fault!(emptyseparator, "The separator is empty");
fault!(reentry, "The lock is already held");
fault!(missinggroup, "The pattern has no such group");
