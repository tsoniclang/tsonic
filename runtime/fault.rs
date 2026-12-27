use crate::Text;
use std::fmt;

#[derive(Debug, Clone)]
pub struct Report {
    message: Text,
    place: &'static str,
}

impl Report {
    pub const fn new(message: Text, place: &'static str) -> Self {
        Self { message, place }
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
    pub closing: bool,
    pub offered: bool,
}

// Keep the flags beside the tag so a failure still occupies two words.
#[derive(Debug, Clone)]
enum Source {
    Owned(Box<Report>, Flags),
    Literal(&'static Report, Flags),
    Close(Flags),
}

#[derive(Debug, Clone)]
pub struct Failure(Source);

impl std::ops::Deref for Failure {
    type Target = Flags;

    fn deref(&self) -> &Flags {
        match &self.0 {
            Source::Owned(_, flags) | Source::Literal(_, flags) | Source::Close(flags) => flags,
        }
    }
}

impl std::ops::DerefMut for Failure {
    fn deref_mut(&mut self) -> &mut Flags {
        match &mut self.0 {
            Source::Owned(_, flags) | Source::Literal(_, flags) | Source::Close(flags) => flags,
        }
    }
}

impl Failure {
    #[cold]
    #[inline(never)]
    pub fn new(message: Text, place: &'static str) -> Self {
        Self(Source::Owned(Box::new(Report::new(message, place)), Flags::default()))
    }

    #[inline]
    pub fn literal(report: &'static Report) -> Self {
        Self(Source::Literal(report, Flags::default()))
    }

    pub fn close() -> Self { Self(Source::Close(Flags { closing: true, offered: false })) }

    #[inline]
    fn report(&self) -> Option<&Report> {
        match &self.0 {
            Source::Owned(report, _) => Some(report),
            Source::Literal(report, _) => Some(report),
            Source::Close(_) => None,
        }
    }

    #[inline]
    pub fn message(&self) -> Text {
        self.report().map_or(Text::literal(""), |r| r.message.clone())
    }

    pub fn place(&self) -> Option<&'static str> { self.report().map(|r| r.place) }
}

#[cfg(test)]
#[test]
fn literal_reports_share_only_the_site_and_message() {
    fn fail() -> Failure { literal_failure!(Text::literal("bad"), "line") }
    let mut a = fail();
    a.closing = true;
    a.offered = true;
    let b = fail();
    assert!(std::ptr::eq(a.report().unwrap(), b.report().unwrap()));
    assert!(!b.closing && !b.offered);
    assert_eq!(b.to_string(), Failure::new(Text::from("bad"), "line").to_string());
    assert_eq!(b.place(), Some("line"));
    assert_eq!(b.message(), Text::literal("bad"));
    assert_eq!(size_of::<Failure>(), 2 * size_of::<usize>());
    assert_eq!(size_of::<Result<i32, Failure>>(), 2 * size_of::<usize>());
}

impl fmt::Display for Failure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if let Some(report) = self.report() {
            write!(f, "Error: {} at {}", report.message, report.place)?;
        }
        Ok(())
    }
}

impl std::error::Error for Failure {}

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
