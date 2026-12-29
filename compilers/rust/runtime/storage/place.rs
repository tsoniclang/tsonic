#![forbid(unsafe_code)]

struct Pair(i32, i32);

fn edit_sibling(Pair(left, right): &mut Pair) -> (i32, i32) {
    let first = &*left;
    *right += 1;
    (*first, *right)
}

#[test]
fn sibling_loans_do_not_overlap() {
    let mut value = Some(Pair(3, 4));
    assert_eq!(edit_sibling(value.as_mut().unwrap()), (3, 5));
    let mut block = crate::Block::new(Pair(6, 7));
    assert_eq!(edit_sibling(&mut block), (6, 8));
    let old = std::mem::replace(&mut value.as_mut().unwrap().1, block.into_inner().1);
    assert_eq!(old, 5);
    assert_eq!(value.take().unwrap().1, 8);
    assert!(value.is_none());
}

#[test]
fn saved_index_keeps_no_element_borrow() {
    let mut values = [4, 7];
    let index = 1;
    let (left, right) = values.split_at_mut(index);
    let first = &left[0];
    right[0] += 1;
    assert_eq!((*first, right[0]), (4, 8));
    assert_eq!(values[index], 8);
    let empty: &mut [i32] = &mut [];
    assert!(empty.split_at_mut(0).1.is_empty());
}
