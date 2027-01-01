#![forbid(unsafe_code)]

use std::borrow::Cow;
use std::{fmt, io, sync::Arc};

#[derive(Debug, Clone)]
pub enum NativeCode { Absent, Number(i32), Name(String) }

#[derive(Debug, Clone)]
enum Cause { Io(Arc<io::Error>), Host(u32, NativeCode) }

#[derive(Debug, Clone)]
pub struct Report {
    message: Cow<'static, str>,
    place: Option<Cow<'static, str>>,
    cause: Option<Cause>,
}

impl Report {
    pub const fn new(message: Cow<'static, str>, place: Option<Cow<'static, str>>) -> Self {
        Self { message, place, cause: None }
    }
}

// Each expansion owns one immutable report. Flags belong to each throw.
#[macro_export]
macro_rules! literal_failure {
    ($message:expr) => {{
        static REPORT: $crate::fault::Report = $crate::fault::Report::new(::std::borrow::Cow::Borrowed($message), None);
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
    pub fn new(message: impl Into<Cow<'static, str>>, place: &'static str) -> Self {
        Self(Source::Owned(Box::new(Report::new(message.into(), Some(Cow::Borrowed(place)))), Flags::default()))
    }

    #[cold]
    pub fn language(message: String) -> Self {
        Self(Source::Owned(Box::new(Report::new(Cow::Owned(message), None)), Flags::default()))
    }

    #[cold]
    pub fn from_io(error: io::Error, place: &'static str) -> Self {
        Self::io(error, Some(Cow::Borrowed(place)))
    }

    fn io(error: io::Error, place: Option<Cow<'static, str>>) -> Self {
        let mut report = Report::new(Cow::Owned(error.to_string()), place);
        report.cause = Some(Cause::Io(Arc::new(error)));
        Self(Source::Owned(Box::new(report), Flags::default()))
    }

    pub fn from_host(kind: Option<u32>, code: NativeCode, message: String, place: String) -> Self {
        let report = Report { message: Cow::Owned(message), place: Some(Cow::Owned(place)), cause: kind.map(|k| Cause::Host(k, code)) };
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
    pub fn message(&self) -> &str { self.report().message.as_ref() }

    pub fn place(&self) -> &str { self.report().place.as_deref().unwrap_or("") }
}

#[cfg(test)]
#[test]
fn literal_reports_share_only_the_site_and_message() {
    fn fail() -> Failure { literal_failure!("bad") }
    let mut a = fail();
    a.offered = true;
    let b = fail();
    assert!(std::ptr::eq(a.report(), b.report()));
    assert!(!b.offered);
    assert!(matches!(b.report().message, Cow::Borrowed("bad")));
    let dynamic = String::from("made");
    let bytes = dynamic.as_ptr();
    let moved = Failure::language(dynamic);
    assert_eq!(moved.message().as_ptr(), bytes);
    assert_eq!(b.to_string(), "Error: bad");
    assert_eq!(b.to_string(), Failure::language(String::from("bad")).to_string());
    assert_eq!(Failure::new("bad", "line").to_string(), "Error: bad\n    at line");
    let error = Failure::from(io::Error::from_raw_os_error(2));
    assert_eq!(error.io_cause().unwrap().raw_os_error(), Some(2));
    assert_eq!(error.place(), "");
    assert_eq!(b.place(), "");
    assert_eq!(b.message(), "bad");
    let native = Failure::new("bad", "native");
    assert!(matches!(native.report().message, Cow::Borrowed("bad")));
    assert_eq!(native.place(), "native");
    assert_eq!(size_of::<Failure>(), 2 * size_of::<usize>());
    assert_eq!(size_of::<Result<i32, Failure>>(), 2 * size_of::<usize>());
}

impl From<io::Error> for Failure {
    #[cold]
    fn from(error: io::Error) -> Self { Self::io(error, None) }
}

impl fmt::Display for Failure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let report = self.report();
        write!(f, "Error: {}", report.message)?;
        if let Some(place) = &report.place {
            if !place.is_empty() { write!(f, "\n    at {place}")?; }
        }
        Ok(())
    }
}

impl std::error::Error for Failure {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        self.io_cause().map(|e| e as &(dyn std::error::Error + 'static))
    }
}

#[cold]
#[inline(never)]
pub fn from_native(error: impl fmt::Display) -> Failure {
    Failure::language(error.to_string())
}

macro_rules! fault {
    ($name:ident, $text:literal) => {
        #[cold]
        #[inline(never)]
        pub fn $name() -> Failure {
            literal_failure!($text)
        }
    };
}

fault!(divisor, "Division by zero");
fault!(overflow, "The result does not fit the type");
fault!(shiftrange, "The shift count is out of range");
fault!(conversion, "The value does not fit the type");
fault!(bounds, "The index is out of range");
fault!(missingkey, "The key is not in the map");
fault!(invalidboundary, "The position is not at the start of a character of this text");
fault!(wrongorder, "The end is before the start");
fault!(emptyseparator, "The separator is empty");
fault!(reentry, "The lock is already held");
fault!(missinggroup, "The pattern has no such group");
