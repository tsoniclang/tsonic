use crate::Text;
use std::fmt;

#[derive(Debug, Clone)]
struct Report {
    message: Text,
    place: &'static str,
}

#[derive(Debug, Clone)]
pub struct Failure {
    report: Option<Box<Report>>,
    pub closing: bool,
    pub offered: bool,
}

impl Failure {
    #[cold]
    #[inline(never)]
    pub fn new(message: Text, place: &'static str) -> Self {
        Self { report: Some(Box::new(Report { message, place })), closing: false, offered: false }
    }

    pub fn close() -> Self { Self { report: None, closing: true, offered: false } }

    pub fn message(&self) -> Text {
        self.report.as_ref().map_or(Text::literal(""), |r| r.message.clone())
    }

    pub fn place(&self) -> Option<&'static str> { self.report.as_ref().map(|r| r.place) }
}

impl fmt::Display for Failure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if let Some(report) = &self.report {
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
