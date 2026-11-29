// Generates a minimal JUnit 5 compatible API (org.junit.jupiter.api) so the
// repository's existing tests compile and run without Maven or JUnit jars.
// Run with: node scripts/gen-shim.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../java-runner");
const api = path.join(root, "org/junit/jupiter/api");
fs.mkdirSync(path.join(api, "function"), { recursive: true });

const ann = (name, target, body = "") => `package org.junit.jupiter.api;
import java.lang.annotation.*;
@Retention(RetentionPolicy.RUNTIME) @Target(${target})
public @interface ${name} {${body}}
`;
fs.writeFileSync(path.join(api, "Test.java"), ann("Test", "ElementType.METHOD"));
fs.writeFileSync(path.join(api, "BeforeEach.java"), ann("BeforeEach", "ElementType.METHOD"));
fs.writeFileSync(path.join(api, "AfterEach.java"), ann("AfterEach", "ElementType.METHOD"));
fs.writeFileSync(path.join(api, "BeforeAll.java"), ann("BeforeAll", "ElementType.METHOD"));
fs.writeFileSync(path.join(api, "AfterAll.java"), ann("AfterAll", "ElementType.METHOD"));
fs.writeFileSync(path.join(api, "DisplayName.java"), ann("DisplayName", "{ElementType.METHOD, ElementType.TYPE}", " String value(); "));
fs.writeFileSync(path.join(api, "Disabled.java"), ann("Disabled", "{ElementType.METHOD, ElementType.TYPE}", ' String value() default ""; '));
fs.writeFileSync(path.join(api, "function/Executable.java"), `package org.junit.jupiter.api.function;
@FunctionalInterface
public interface Executable { void execute() throws Throwable; }
`);
fs.writeFileSync(path.join(api, "AssertionFailedError.java"), `package org.junit.jupiter.api;
public class AssertionFailedError extends AssertionError {
  public AssertionFailedError(String message) { super(message); }
}
`);

const prims = [["byte", "Byte"], ["short", "Short"], ["int", "Integer"], ["long", "Long"], ["float", "Float"], ["double", "Double"], ["char", "Character"]];
let s = `package org.junit.jupiter.api;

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
`;
for (const [p, w] of prims) {
  for (const [x, y] of [[p, p], [p, w], [w, p], [w, w]]) {
    s += `  public static void assertEquals(${x} e, ${y} a) { checkEq((${w}) e, (${w}) a, null); }\n`;
    s += `  public static void assertEquals(${x} e, ${y} a, String m) { checkEq((${w}) e, (${w}) a, m); }\n`;
    s += `  public static void assertEquals(${x} e, ${y} a, Supplier<String> m) { checkEq((${w}) e, (${w}) a, m.get()); }\n`;
  }
  s += `  public static void assertNotEquals(${p} e, ${p} a) { checkNotEq(e, a, null); }\n`;
  s += `  public static void assertNotEquals(${p} e, ${p} a, String m) { checkNotEq(e, a, m); }\n`;
}
for (const t of ["boolean", "byte", "short", "int", "long", "float", "double", "char", "Object"]) {
  s += `  public static void assertArrayEquals(${t}[] e, ${t}[] a) { checkEq(e, a, null); }\n`;
  s += `  public static void assertArrayEquals(${t}[] e, ${t}[] a, String m) { checkEq(e, a, m); }\n`;
  s += `  public static void assertArrayEquals(${t}[] e, ${t}[] a, Supplier<String> m) { checkEq(e, a, m.get()); }\n`;
}
s += `  public static void assertArrayEquals(double[] e, double[] a, double d) {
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
    for (Executable e : exs) { try { e.execute(); } catch (Throwable t) { sb.append("\\n  ").append(t.getMessage()); } }
    if (sb.length() > 0) throw new AssertionFailedError("Multiple failures:" + sb);
  }
}
`;
fs.writeFileSync(path.join(api, "Assertions.java"), s);
console.log("shim written to", api);
