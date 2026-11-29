package org.junit.jupiter.api;

import java.util.Arrays;
import java.util.Iterator;
import java.util.Objects;
import java.util.function.Supplier;
import org.junit.jupiter.api.function.Executable;

/** Minimal JUnit 5 compatible Assertions used by the in-app runner. */
public final class Assertions {
  private Assertions() {}

  static String fmt(Object o) {
    if (o == null) return "null";
    if (o.getClass().isArray()) {
      String d = Arrays.deepToString(new Object[]{o});
      return d.substring(1, d.length() - 1);
    }
    return String.valueOf(o);
  }
  static String prefix(String m) { return (m == null || m.isEmpty()) ? "" : m + " ==> "; }
  static AssertionFailedError failure(String m, Object exp, Object act) {
    return new AssertionFailedError(prefix(m) + "expected: <" + fmt(exp) + "> but was: <" + fmt(act) + ">");
  }
  static boolean eq(Object a, Object b) {
    if (a instanceof Double && b instanceof Double) return Double.doubleToLongBits((Double) a) == Double.doubleToLongBits((Double) b);
    if (a instanceof Float && b instanceof Float) return Float.floatToIntBits((Float) a) == Float.floatToIntBits((Float) b);
    return Objects.deepEquals(a, b);
  }
  static void checkEq(Object exp, Object act, String m) { if (!eq(exp, act)) throw failure(m, exp, act); }
  static void checkNotEq(Object un, Object act, String m) {
    if (eq(un, act)) throw new AssertionFailedError(prefix(m) + "expected: not equal but was: <" + fmt(act) + ">");
  }

  public static void assertEquals(Object e, Object a) { checkEq(e, a, null); }
  public static void assertEquals(Object e, Object a, String m) { checkEq(e, a, m); }
  public static void assertEquals(Object e, Object a, Supplier<String> m) { checkEq(e, a, m.get()); }
  public static void assertNotEquals(Object e, Object a) { checkNotEq(e, a, null); }
  public static void assertNotEquals(Object e, Object a, String m) { checkNotEq(e, a, m); }
  public static void assertEquals(double e, double a, double d) { assertEquals(e, a, d, (String) null); }
  public static void assertEquals(double e, double a, double d, String m) { if (Math.abs(e - a) > d) throw failure(m, e, a); }
  public static void assertEquals(float e, float a, float d) { if (Math.abs(e - a) > d) throw failure(null, e, a); }
  public static void assertEquals(byte e, byte a) { checkEq((Byte) e, (Byte) a, null); }
  public static void assertEquals(byte e, byte a, String m) { checkEq((Byte) e, (Byte) a, m); }
  public static void assertEquals(byte e, byte a, Supplier<String> m) { checkEq((Byte) e, (Byte) a, m.get()); }
  public static void assertEquals(byte e, Byte a) { checkEq((Byte) e, (Byte) a, null); }
  public static void assertEquals(byte e, Byte a, String m) { checkEq((Byte) e, (Byte) a, m); }
  public static void assertEquals(byte e, Byte a, Supplier<String> m) { checkEq((Byte) e, (Byte) a, m.get()); }
  public static void assertEquals(Byte e, byte a) { checkEq((Byte) e, (Byte) a, null); }
  public static void assertEquals(Byte e, byte a, String m) { checkEq((Byte) e, (Byte) a, m); }
  public static void assertEquals(Byte e, byte a, Supplier<String> m) { checkEq((Byte) e, (Byte) a, m.get()); }
  public static void assertEquals(Byte e, Byte a) { checkEq((Byte) e, (Byte) a, null); }
  public static void assertEquals(Byte e, Byte a, String m) { checkEq((Byte) e, (Byte) a, m); }
  public static void assertEquals(Byte e, Byte a, Supplier<String> m) { checkEq((Byte) e, (Byte) a, m.get()); }
  public static void assertNotEquals(byte e, byte a) { checkNotEq(e, a, null); }
  public static void assertNotEquals(byte e, byte a, String m) { checkNotEq(e, a, m); }
  public static void assertEquals(short e, short a) { checkEq((Short) e, (Short) a, null); }
  public static void assertEquals(short e, short a, String m) { checkEq((Short) e, (Short) a, m); }
  public static void assertEquals(short e, short a, Supplier<String> m) { checkEq((Short) e, (Short) a, m.get()); }
  public static void assertEquals(short e, Short a) { checkEq((Short) e, (Short) a, null); }
  public static void assertEquals(short e, Short a, String m) { checkEq((Short) e, (Short) a, m); }
  public static void assertEquals(short e, Short a, Supplier<String> m) { checkEq((Short) e, (Short) a, m.get()); }
  public static void assertEquals(Short e, short a) { checkEq((Short) e, (Short) a, null); }
  public static void assertEquals(Short e, short a, String m) { checkEq((Short) e, (Short) a, m); }
  public static void assertEquals(Short e, short a, Supplier<String> m) { checkEq((Short) e, (Short) a, m.get()); }
  public static void assertEquals(Short e, Short a) { checkEq((Short) e, (Short) a, null); }
  public static void assertEquals(Short e, Short a, String m) { checkEq((Short) e, (Short) a, m); }
  public static void assertEquals(Short e, Short a, Supplier<String> m) { checkEq((Short) e, (Short) a, m.get()); }
  public static void assertNotEquals(short e, short a) { checkNotEq(e, a, null); }
  public static void assertNotEquals(short e, short a, String m) { checkNotEq(e, a, m); }
  public static void assertEquals(int e, int a) { checkEq((Integer) e, (Integer) a, null); }
  public static void assertEquals(int e, int a, String m) { checkEq((Integer) e, (Integer) a, m); }
  public static void assertEquals(int e, int a, Supplier<String> m) { checkEq((Integer) e, (Integer) a, m.get()); }
  public static void assertEquals(int e, Integer a) { checkEq((Integer) e, (Integer) a, null); }
  public static void assertEquals(int e, Integer a, String m) { checkEq((Integer) e, (Integer) a, m); }
  public static void assertEquals(int e, Integer a, Supplier<String> m) { checkEq((Integer) e, (Integer) a, m.get()); }
  public static void assertEquals(Integer e, int a) { checkEq((Integer) e, (Integer) a, null); }
  public static void assertEquals(Integer e, int a, String m) { checkEq((Integer) e, (Integer) a, m); }
  public static void assertEquals(Integer e, int a, Supplier<String> m) { checkEq((Integer) e, (Integer) a, m.get()); }
  public static void assertEquals(Integer e, Integer a) { checkEq((Integer) e, (Integer) a, null); }
  public static void assertEquals(Integer e, Integer a, String m) { checkEq((Integer) e, (Integer) a, m); }
  public static void assertEquals(Integer e, Integer a, Supplier<String> m) { checkEq((Integer) e, (Integer) a, m.get()); }
  public static void assertNotEquals(int e, int a) { checkNotEq(e, a, null); }
  public static void assertNotEquals(int e, int a, String m) { checkNotEq(e, a, m); }
  public static void assertEquals(long e, long a) { checkEq((Long) e, (Long) a, null); }
  public static void assertEquals(long e, long a, String m) { checkEq((Long) e, (Long) a, m); }
  public static void assertEquals(long e, long a, Supplier<String> m) { checkEq((Long) e, (Long) a, m.get()); }
  public static void assertEquals(long e, Long a) { checkEq((Long) e, (Long) a, null); }
  public static void assertEquals(long e, Long a, String m) { checkEq((Long) e, (Long) a, m); }
  public static void assertEquals(long e, Long a, Supplier<String> m) { checkEq((Long) e, (Long) a, m.get()); }
  public static void assertEquals(Long e, long a) { checkEq((Long) e, (Long) a, null); }
  public static void assertEquals(Long e, long a, String m) { checkEq((Long) e, (Long) a, m); }
  public static void assertEquals(Long e, long a, Supplier<String> m) { checkEq((Long) e, (Long) a, m.get()); }
  public static void assertEquals(Long e, Long a) { checkEq((Long) e, (Long) a, null); }
  public static void assertEquals(Long e, Long a, String m) { checkEq((Long) e, (Long) a, m); }
  public static void assertEquals(Long e, Long a, Supplier<String> m) { checkEq((Long) e, (Long) a, m.get()); }
  public static void assertNotEquals(long e, long a) { checkNotEq(e, a, null); }
  public static void assertNotEquals(long e, long a, String m) { checkNotEq(e, a, m); }
  public static void assertEquals(float e, float a) { checkEq((Float) e, (Float) a, null); }
  public static void assertEquals(float e, float a, String m) { checkEq((Float) e, (Float) a, m); }
  public static void assertEquals(float e, float a, Supplier<String> m) { checkEq((Float) e, (Float) a, m.get()); }
  public static void assertEquals(float e, Float a) { checkEq((Float) e, (Float) a, null); }
  public static void assertEquals(float e, Float a, String m) { checkEq((Float) e, (Float) a, m); }
  public static void assertEquals(float e, Float a, Supplier<String> m) { checkEq((Float) e, (Float) a, m.get()); }
  public static void assertEquals(Float e, float a) { checkEq((Float) e, (Float) a, null); }
  public static void assertEquals(Float e, float a, String m) { checkEq((Float) e, (Float) a, m); }
  public static void assertEquals(Float e, float a, Supplier<String> m) { checkEq((Float) e, (Float) a, m.get()); }
  public static void assertEquals(Float e, Float a) { checkEq((Float) e, (Float) a, null); }
  public static void assertEquals(Float e, Float a, String m) { checkEq((Float) e, (Float) a, m); }
  public static void assertEquals(Float e, Float a, Supplier<String> m) { checkEq((Float) e, (Float) a, m.get()); }
  public static void assertNotEquals(float e, float a) { checkNotEq(e, a, null); }
  public static void assertNotEquals(float e, float a, String m) { checkNotEq(e, a, m); }
  public static void assertEquals(double e, double a) { checkEq((Double) e, (Double) a, null); }
  public static void assertEquals(double e, double a, String m) { checkEq((Double) e, (Double) a, m); }
  public static void assertEquals(double e, double a, Supplier<String> m) { checkEq((Double) e, (Double) a, m.get()); }
  public static void assertEquals(double e, Double a) { checkEq((Double) e, (Double) a, null); }
  public static void assertEquals(double e, Double a, String m) { checkEq((Double) e, (Double) a, m); }
  public static void assertEquals(double e, Double a, Supplier<String> m) { checkEq((Double) e, (Double) a, m.get()); }
  public static void assertEquals(Double e, double a) { checkEq((Double) e, (Double) a, null); }
  public static void assertEquals(Double e, double a, String m) { checkEq((Double) e, (Double) a, m); }
  public static void assertEquals(Double e, double a, Supplier<String> m) { checkEq((Double) e, (Double) a, m.get()); }
  public static void assertEquals(Double e, Double a) { checkEq((Double) e, (Double) a, null); }
  public static void assertEquals(Double e, Double a, String m) { checkEq((Double) e, (Double) a, m); }
  public static void assertEquals(Double e, Double a, Supplier<String> m) { checkEq((Double) e, (Double) a, m.get()); }
  public static void assertNotEquals(double e, double a) { checkNotEq(e, a, null); }
  public static void assertNotEquals(double e, double a, String m) { checkNotEq(e, a, m); }
  public static void assertEquals(char e, char a) { checkEq((Character) e, (Character) a, null); }
  public static void assertEquals(char e, char a, String m) { checkEq((Character) e, (Character) a, m); }
  public static void assertEquals(char e, char a, Supplier<String> m) { checkEq((Character) e, (Character) a, m.get()); }
  public static void assertEquals(char e, Character a) { checkEq((Character) e, (Character) a, null); }
  public static void assertEquals(char e, Character a, String m) { checkEq((Character) e, (Character) a, m); }
  public static void assertEquals(char e, Character a, Supplier<String> m) { checkEq((Character) e, (Character) a, m.get()); }
  public static void assertEquals(Character e, char a) { checkEq((Character) e, (Character) a, null); }
  public static void assertEquals(Character e, char a, String m) { checkEq((Character) e, (Character) a, m); }
  public static void assertEquals(Character e, char a, Supplier<String> m) { checkEq((Character) e, (Character) a, m.get()); }
  public static void assertEquals(Character e, Character a) { checkEq((Character) e, (Character) a, null); }
  public static void assertEquals(Character e, Character a, String m) { checkEq((Character) e, (Character) a, m); }
  public static void assertEquals(Character e, Character a, Supplier<String> m) { checkEq((Character) e, (Character) a, m.get()); }
  public static void assertNotEquals(char e, char a) { checkNotEq(e, a, null); }
  public static void assertNotEquals(char e, char a, String m) { checkNotEq(e, a, m); }
  public static void assertArrayEquals(boolean[] e, boolean[] a) { checkEq(e, a, null); }
  public static void assertArrayEquals(boolean[] e, boolean[] a, String m) { checkEq(e, a, m); }
  public static void assertArrayEquals(boolean[] e, boolean[] a, Supplier<String> m) { checkEq(e, a, m.get()); }
  public static void assertArrayEquals(byte[] e, byte[] a) { checkEq(e, a, null); }
  public static void assertArrayEquals(byte[] e, byte[] a, String m) { checkEq(e, a, m); }
  public static void assertArrayEquals(byte[] e, byte[] a, Supplier<String> m) { checkEq(e, a, m.get()); }
  public static void assertArrayEquals(short[] e, short[] a) { checkEq(e, a, null); }
  public static void assertArrayEquals(short[] e, short[] a, String m) { checkEq(e, a, m); }
  public static void assertArrayEquals(short[] e, short[] a, Supplier<String> m) { checkEq(e, a, m.get()); }
  public static void assertArrayEquals(int[] e, int[] a) { checkEq(e, a, null); }
  public static void assertArrayEquals(int[] e, int[] a, String m) { checkEq(e, a, m); }
  public static void assertArrayEquals(int[] e, int[] a, Supplier<String> m) { checkEq(e, a, m.get()); }
  public static void assertArrayEquals(long[] e, long[] a) { checkEq(e, a, null); }
  public static void assertArrayEquals(long[] e, long[] a, String m) { checkEq(e, a, m); }
  public static void assertArrayEquals(long[] e, long[] a, Supplier<String> m) { checkEq(e, a, m.get()); }
  public static void assertArrayEquals(float[] e, float[] a) { checkEq(e, a, null); }
  public static void assertArrayEquals(float[] e, float[] a, String m) { checkEq(e, a, m); }
  public static void assertArrayEquals(float[] e, float[] a, Supplier<String> m) { checkEq(e, a, m.get()); }
  public static void assertArrayEquals(double[] e, double[] a) { checkEq(e, a, null); }
  public static void assertArrayEquals(double[] e, double[] a, String m) { checkEq(e, a, m); }
  public static void assertArrayEquals(double[] e, double[] a, Supplier<String> m) { checkEq(e, a, m.get()); }
  public static void assertArrayEquals(char[] e, char[] a) { checkEq(e, a, null); }
  public static void assertArrayEquals(char[] e, char[] a, String m) { checkEq(e, a, m); }
  public static void assertArrayEquals(char[] e, char[] a, Supplier<String> m) { checkEq(e, a, m.get()); }
  public static void assertArrayEquals(Object[] e, Object[] a) { checkEq(e, a, null); }
  public static void assertArrayEquals(Object[] e, Object[] a, String m) { checkEq(e, a, m); }
  public static void assertArrayEquals(Object[] e, Object[] a, Supplier<String> m) { checkEq(e, a, m.get()); }
  public static void assertArrayEquals(double[] e, double[] a, double d) {
    if (e.length != a.length) throw failure(null, e, a);
    for (int i = 0; i < e.length; i++) if (Math.abs(e[i] - a[i]) > d) throw failure("array contents differ at index [" + i + "]", e[i], a[i]);
  }

  public static void assertIterableEquals(Iterable<?> e, Iterable<?> a) { assertIterableEquals(e, a, null); }
  public static void assertIterableEquals(Iterable<?> e, Iterable<?> a, String m) {
    Iterator<?> i = e.iterator(), j = a.iterator();
    while (i.hasNext() && j.hasNext()) if (!eq(i.next(), j.next())) throw failure(m, e, a);
    if (i.hasNext() || j.hasNext()) throw failure(m, e, a);
  }

  public static void assertTrue(boolean c) { assertTrue(c, (String) null); }
  public static void assertTrue(boolean c, String m) { if (!c) throw new AssertionFailedError(prefix(m) + "expected: <true> but was: <false>"); }
  public static void assertTrue(boolean c, Supplier<String> m) { assertTrue(c, m.get()); }
  public static void assertFalse(boolean c) { assertFalse(c, (String) null); }
  public static void assertFalse(boolean c, String m) { if (c) throw new AssertionFailedError(prefix(m) + "expected: <false> but was: <true>"); }
  public static void assertFalse(boolean c, Supplier<String> m) { assertFalse(c, m.get()); }
  public static void assertNull(Object o) { assertNull(o, (String) null); }
  public static void assertNull(Object o, String m) { if (o != null) throw failure(m, null, o); }
  public static void assertNotNull(Object o) { assertNotNull(o, (String) null); }
  public static void assertNotNull(Object o, String m) { if (o == null) throw new AssertionFailedError(prefix(m) + "expected: not <null>"); }
  public static void assertSame(Object e, Object a) { if (e != a) throw failure("not the same instance", e, a); }
  public static void assertNotSame(Object e, Object a) { if (e == a) throw new AssertionFailedError("expected: not same instance"); }

  public static <V> V fail() { throw new AssertionFailedError("fail"); }
  public static <V> V fail(String m) { throw new AssertionFailedError(m); }
  public static <T extends Throwable> T assertThrows(Class<T> type, Executable ex) { return assertThrows(type, ex, null); }
  public static <T extends Throwable> T assertThrows(Class<T> type, Executable ex, String m) {
    try { ex.execute(); } catch (Throwable t) {
      if (type.isInstance(t)) return type.cast(t);
      throw new AssertionFailedError(prefix(m) + "Unexpected exception type thrown, expected: <" + type.getName() + "> but was: <" + t.getClass().getName() + ">");
    }
    throw new AssertionFailedError(prefix(m) + "Expected " + type.getName() + " to be thrown, but nothing was thrown.");
  }
  public static void assertDoesNotThrow(Executable ex) {
    try { ex.execute(); } catch (Throwable t) { throw new AssertionFailedError("Unexpected exception thrown: " + t); }
  }
  public static void assertAll(Executable... exs) {
    StringBuilder sb = new StringBuilder();
    for (Executable e : exs) { try { e.execute(); } catch (Throwable t) { sb.append("\n  ").append(t.getMessage()); } }
    if (sb.length() > 0) throw new AssertionFailedError("Multiple failures:" + sb);
  }
}
