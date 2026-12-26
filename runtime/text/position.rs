use crate::{Failure, Text, fault, list};

// Only this module constructs positions. The offset is a UTF-8 boundary in
// the retained text, including the boundary immediately after the last scalar.
#[derive(Clone, Debug, Eq, PartialEq, Hash)]
pub struct Position {
    text: Text,
    byte: usize,
}

#[inline]
pub(crate) fn position(text: &Text, byte: usize) -> Position {
    debug_assert!(text.is_char_boundary(byte));
    Position { text: text.clone(), byte }
}

#[inline]
pub(crate) fn checked(text: &Text, pos: &Position, site: &'static str) -> Result<usize, Failure> {
    if text != &pos.text { Err(fault::foreignplace(site)) } else { Ok(pos.byte) }
}

#[inline]
pub fn start(text: &Text) -> Position { position(text, 0) }
#[inline]
pub fn end(text: &Text) -> Position { position(text, text.len()) }

#[inline]
fn search(text: &str, needle: &str) -> Option<usize> {
    if let [byte] = needle.as_bytes() {
        text.find(char::from(*byte))
    } else {
        text.find(needle)
    }
}

#[inline]
pub fn find(text: &Text, needle: &Text) -> Option<Position> {
    search(text, needle).map(|byte| position(text, byte))
}

#[inline]
pub fn find_from(text: &Text, needle: &Text, from: &Position, site: &'static str) -> Result<Option<Position>, Failure> {
    let base = checked(text, from, site)?;
    Ok(search(&text[base..], needle).map(|n| position(text, base + n)))
}

#[inline]
pub fn find_last(text: &Text, needle: &Text) -> Option<Position> {
    let byte = match needle.as_bytes() {
        [byte] => text.rfind(char::from(*byte)),
        _ => text.rfind(needle.as_str()),
    }?;
    Some(position(text, byte))
}

#[inline]
pub fn after(pos: &Position, needle: &Text) -> Option<Position> {
    pos.text[pos.byte..].starts_with(needle.as_str())
        .then(|| position(&pos.text, pos.byte + needle.len()))
}

#[inline]
pub fn next(pos: &Position) -> Option<Position> {
    let ch = pos.text[pos.byte..].chars().next()?;
    Some(position(&pos.text, pos.byte + ch.len_utf8()))
}

#[inline]
pub fn previous(pos: &Position) -> Option<Position> {
    let ch = pos.text[..pos.byte].chars().next_back()?;
    Some(position(&pos.text, pos.byte - ch.len_utf8()))
}

#[inline]
pub fn code(pos: &Position) -> Option<u32> { pos.text[pos.byte..].chars().next().map(u32::from) }

pub fn offset16(text: &Text, pos: &Position, site: &'static str) -> Result<u32, Failure> {
    let byte = checked(text, pos, site)?;
    Ok(list::count(text[..byte].encode_utf16().count()))
}

pub fn at16(text: &Text, offset: u32) -> Option<Position> {
    let mut remaining = offset as usize;
    for (byte, ch) in text.char_indices() {
        if remaining == 0 { return Some(position(text, byte)); }
        remaining = remaining.checked_sub(ch.len_utf16())?;
    }
    (remaining == 0).then(|| end(text))
}

#[inline]
pub fn tail(text: &Text, from: &Position, site: &'static str) -> Result<Text, Failure> {
    let first = checked(text, from, site)?;
    Ok(Text::from(&text[first..]))
}

#[inline]
pub fn slice(text: &Text, from: &Position, to: &Position, site: &'static str) -> Result<Text, Failure> {
    slice_view(text, from, to, site).map(Text::from)
}

#[inline]
pub fn slice_byte_count(text: &Text, from: &Position, to: &Position, site: &'static str) -> Result<u32, Failure> {
    slice_view(text, from, to, site).map(|part| list::count(part.len()))
}

#[inline]
fn slice_view<'a>(text: &'a Text, from: &Position, to: &Position, site: &'static str) -> Result<&'a str, Failure> {
    let first = checked(text, from, site)?;
    let last = checked(text, to, site)?;
    if first > last { return Err(fault::wrongorder(site)); }
    Ok(&text[first..last])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn search_keeps_absolute_boundaries() {
        let text = Text::from("a😀a");
        for needle in ["", "a", "😀", "a😀", "z", "😀a"] {
            let word = Text::literal(needle);
            assert_eq!(find(&text, &word).map(|p| p.byte), text.find(needle));
            assert_eq!(find_last(&text, &word).map(|p| p.byte), text.rfind(needle));
            let found = find_from(&text, &word, &position(&text, 1), "p").unwrap();
            assert_eq!(found.map(|p| p.byte), text[1..].find(needle).map(|n| n + 1));
        }
    }

    #[test]
    fn positions_retain_values_and_use_scalar_boundaries() {
        let text = Text::from("a😀b");
        let p = next(&start(&text)).unwrap();
        let q = after(&p, &Text::literal("😀")).unwrap();
        assert_eq!(previous(&q), Some(p.clone()));
        assert_eq!(code(&p), Some(0x1f600));
        assert_eq!(at16(&text, 2), None);
        assert_eq!(at16(&text, 3), Some(q.clone()));
        assert_eq!(offset16(&Text::literal("a😀b"), &q, "p").unwrap(), 3);
        assert_eq!(slice(&text, &p, &q, "p").unwrap().as_str(), "😀");
        assert_eq!(find_from(&text, &Text::literal(""), &q, "p").unwrap(), Some(q.clone()));
        assert!(slice(&text, &q, &p, "p").is_err());
        assert!(tail(&Text::literal("abc"), &q, "p").is_err());
        drop(text);
        assert_eq!(code(&q), Some(98));
        assert_eq!(code(&next(&q).unwrap()), None);
    }
}

// Every comparison, including equality, must reject unrelated texts.
macro_rules! compare {
    ($name:ident, $operator:tt) => {
        #[inline]
        pub fn $name(a: &Position, b: &Position, site: &'static str) -> Result<bool, Failure> {
            Ok(a.byte $operator checked(&a.text, b, site)?)
        }
    };
}

compare!(equal, ==);
compare!(different, !=);
compare!(less, <);
compare!(less_equal, <=);
compare!(greater, >);
compare!(greater_equal, >=);

#[test]
fn positions_require_equal_text_even_for_inequality() {
    let a = Text::from("λ");
    let b = Text::from("λ");
    let c = Text::from("x");
    assert!(equal(&start(&a), &start(&b), "a").unwrap());
    assert!(less(&start(&a), &end(&b), "b").unwrap());
    assert!(different(&start(&a), &start(&c), "c").is_err());
    assert!(greater_equal(&end(&a), &start(&c), "c").is_err());
}

#[test]
fn measured_slice_validates_both_positions() {
    let a = Text::from("λ😀");
    let b = Text::from("x");
    let bytes = |x: Position, y: Position| slice_byte_count(&a, &x, &y, "site");
    assert_eq!(bytes(next(&start(&a)).unwrap(), end(&a)).unwrap(), 4);
    assert_eq!(bytes(end(&a), end(&a)).unwrap(), 0);
    assert!(bytes(end(&a), start(&a)).is_err());
    assert!(bytes(start(&b), end(&a)).is_err());
    assert!(bytes(start(&a), end(&b)).is_err());
}

// Generated only for nonescaping searches on the same immutable text.
#[inline]
pub fn find_offset(text: &Text, needle: &Text) -> Option<usize> {
    search(text, needle)
}

#[inline]
pub fn slice_offsets(text: &Text, from: &usize, to: &usize, site: &'static str) -> Result<Text, Failure> {
    if from > to { return Err(fault::wrongorder(site)); }
    Ok(Text::from(&text[*from..*to]))
}

#[inline]
pub fn offset_byte_count(_: &Text, from: &usize, to: &usize, site: &'static str) -> Result<u32, Failure> {
    to.checked_sub(*from).map(list::count).ok_or_else(|| fault::wrongorder(site))
}

#[test]
fn common_origin_does_not_guarantee_order() {
    let text = Text::literal("}π{");
    let left = find_offset(&text, &Text::literal("{")).unwrap();
    let right = find_offset(&text, &Text::literal("}")).unwrap();
    assert!(offset_byte_count(&text, &left, &right, "slice").is_err());
    assert!(slice_offsets(&text, &left, &right, "slice").is_err());
    assert_eq!(offset_byte_count(&text, &right, &left, "slice").unwrap(), 3);
}
