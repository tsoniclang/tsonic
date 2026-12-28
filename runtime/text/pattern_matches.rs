#![forbid(unsafe_code)]

use crate::{
    Failure, Text,
    pattern::{Match, RegExp, after},
    sequence::{Cursor, Sequence, cursor},
};

struct Matches {
    pattern: RegExp,
    text: Text,
    next: Option<usize>,
}

impl Cursor<Match> for Matches {
    fn step(&mut self) -> Result<Option<Match>, Failure> {
        let Some(at) = self.next.take() else { return Ok(None) };
        let Some(found) = self.pattern.find(&self.text, at) else { return Ok(None) };
        self.next = after(&self.text, &found.span());
        Ok(Some(found))
    }

    fn close(self: Box<Self>) -> Result<(), Failure> { Ok(()) }
}

pub fn matches(pattern: &RegExp, text: &Text) -> Sequence<Match> {
    cursor(Matches { pattern: pattern.clone(), text: text.clone(), next: Some(0) })
}

#[test]
fn one_request_per_scalar_boundary_and_one_at_end() {
    use crate::sequence::Advance;
    let empty = RegExp::literal("(?:)", false, false, false);
    let mut source = matches(&empty, &Text::from("π😀"));
    for at in [0, 2, 6] {
        let Advance::Item(rest, item) = source.next() else { panic!() };
        assert_eq!(item.span(), at..at);
        source = rest;
    }
    assert!(matches!(source.next(), Advance::Exhausted));
}
