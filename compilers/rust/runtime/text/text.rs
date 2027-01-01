#![forbid(unsafe_code)]

#[inline]
pub fn join(parts: &[&str]) -> String { parts.concat() }

#[inline]
pub fn separated<T: std::borrow::Borrow<str>>(parts: &[T], separator: &str) -> String {
    parts.join(separator)
}

#[inline]
pub fn template(parts: std::fmt::Arguments<'_>) -> String { std::fmt::format(parts) }

#[test]
fn growing_preserves_retained_text() {
    use std::fmt::Write;
    let mut text = String::from("λ");
    text.push('😀');
    let previous = text.clone();
    text.push_str(&previous);
    for _ in 0..1000 { text.push('π'); }
    let kept = text.clone();
    write!(text, "{}{}", 5, true).unwrap();
    assert_eq!(text, format!("{kept}5true"));
    text = previous.clone();
    text.push_str(&kept[previous.len()..]);
    assert_eq!(previous, "λ😀");
    assert_eq!(text, format!("λ😀λ😀{}", "π".repeat(1000)));
}

#[test]
fn extend_preserves_other_owners() {
    let mut text = String::from("π");
    text.push('!');
    let old = text.clone();
    text.push_str(&old);
    assert_eq!(old, "π!");
    assert_eq!(text, join(&["π", "!", "π!"]));
    assert_eq!(size_of::<Option<String>>(), 3 * size_of::<usize>());
    assert_eq!(join(&[]), "");
}

#[test]
fn integer_template() {
    for size in [0, 62, 63, 64, 65, 1000] {
        let start = "x".repeat(size);
        assert_eq!(template(format_args!("{start}π{}", u64::MAX)), format!("{start}π{}", u64::MAX));
    }
    let word = "π";
    assert_eq!(template(format_args!("{word} {} {}", i64::MIN, true)), "π -9223372036854775808 true");
}

#[test]
fn decimal_boundaries() {
    assert_eq!(template(format_args!("{}", u128::MAX)), "340282366920938463463374607431768211455");
    for n in [i128::MIN, i64::MIN as i128, -10, -1, 0, 9, 10, 100, u64::MAX as i128] {
        assert_eq!(template(format_args!("{n}")), n.to_string());
    }
}

#[test]
fn nested_part_keeps_only_its_selected_prefix_on_extension() {
    let mut source = String::from("aπ😀bc");
    let outer = source[1..8].to_owned();
    let mut inner = outer[2..6].to_owned();
    assert_eq!(inner, "😀");
    assert_eq!(inner.get(0..0), Some(""));
    let full = inner.clone();
    source.push('!');
    inner.push('π');
    assert_eq!(source, "aπ😀bc!");
    assert_eq!(inner, "😀π");
    assert_eq!(std::thread::spawn(move || full).join().unwrap(), "😀");
    assert_eq!(outer, "π😀b");
}

#[test]
fn checked_ranges_borrow_the_source() {
    use std::ops::Range;
    let source = String::from("aπ😀bc");
    let outer = source.get(1..8).unwrap();
    let inner = outer.get(2..6).unwrap();
    assert!(std::ptr::eq(outer, &source[1..8]));
    assert!(std::ptr::eq(inner, &source[3..7]));
    assert_eq!(inner.get(4..4), Some(""));
    assert_eq!("aπ".get(1..3), Some("π"));
    let refused = |bytes: Range<usize>| outer.get(bytes).is_none();
    assert!(refused(1..6));
    assert!(refused(2..4));
    assert!(refused(1..1));
    assert!(refused(2..8));
    assert!(refused(8..8));
    assert!(refused(Range { start: 6, end: 2 }));
}

#[cfg(target_pointer_width = "64")]
#[test]
fn wide_input_does_not_wrap() {
    let last = u32::MAX as usize;
    assert!("x".get(last..last + 1).is_none());
    assert!("x".get(last + 1..last + 2).is_none());
}

#[test]
fn retained_operations_keep_selected_bytes() {
    use crate::{split, words};
    let mut input = String::from("  π,λ  ");
    let view = words::trim(&input);
    assert!(std::ptr::eq(view, &input[2..input.len()-2]));
    assert_eq!(separated(&[view, view], ":"), "π,λ:π,λ");
    let mut trimmed = view.to_owned();
    let parts = split::split(&trimmed, ',').unwrap();
    input.clear();
    assert_eq!(trimmed, "π,λ");
    trimmed.clear();
    assert_eq!(parts, ["π", "λ"]);
}
