#![forbid(unsafe_code)]

use crate::list;
use std::cmp::Ordering;

#[inline]
pub fn compare(a: &str, b: &str) -> i32 {
    match a.cmp(b) {
        Ordering::Less => -1,
        Ordering::Equal => 0,
        Ordering::Greater => 1,
    }
}

pub fn bytes(text: &str) -> Vec<u8> {
    list::count(text.len());
    text.as_bytes().to_vec()
}
pub fn from_bytes(value: &[u8]) -> Option<String> { str::from_utf8(value).ok().map(String::from) }
#[inline]
pub fn from_code(code: u32) -> Option<String> {
    let ch = char::from_u32(code)?;
    Some(ch.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encoding_does_not_replace_invalid_scalars() {
        assert_eq!(from_bytes(&[0xed, 0xa0, 0x80]), None);
        assert_eq!(from_bytes(&[0xf0, 0x9f]), None);
        assert_eq!(from_code(0xdfff), None);
        let text = from_code(0x1f600).unwrap();
        assert_eq!(list::count(text.len()), 4);
        assert_eq!(list::count(text.chars().count()), 1);
        assert_eq!(text.chars().map(u32::from).collect::<Vec<_>>(), [0x1f600]);
        assert_eq!(from_bytes(&bytes(&text)), Some(text));
    }
}

fn blank(c: char) -> bool {
    matches!(c as u32, 9..=13 | 0x20 | 0x85 | 0xa0 | 0x1680 | 0x2000..=0x200a
        | 0x2028 | 0x2029 | 0x202f | 0x205f | 0x3000)
}

pub fn trim(text: &str) -> &str {
    text.trim_matches(blank)
}

#[test]
fn trim_keeps_non_space_scalars() {
    assert_eq!(trim("\u{85}\u{feff} \u{3000}"), "\u{feff}");
}

#[inline]
pub fn append(target: &mut String, value: impl std::fmt::Display) {
    use std::fmt::Write;
    write!(target, "{value}").unwrap();
}

#[test]
fn suffix_keeps_its_independent_value() {
    let mut value = String::from("λ");
    let previous = value.clone();
    value.push_str(&previous);
    assert_eq!(previous, "λ");
    assert_eq!(value.as_str(), "λλ");
    let piece = String::from("δ");
    value.push_str(&piece);
    assert_eq!(value.as_str(), "λλδ");
    assert_eq!(piece.as_str(), "δ");
    append(&mut value, -17);
    append(&mut value, true);
    append(&mut value, '😀');
    assert_eq!(value, "λλδ-17true😀");
}
