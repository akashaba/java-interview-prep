import java.lang.reflect.Array;
import java.lang.reflect.Constructor;
import java.lang.reflect.Executable;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.Type;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Queue;
import java.util.Set;
import org.junit.jupiter.api.AssertionFailedError;

/**
 * Runs LeetCode-style examples without hand-written test code.
 * Example text like "[2,7,11,15]" is parsed and converted to whatever parameter type the
 * method declares (found by reflection), and results are compared as JSON-like values.
 */
public final class LC {
  private LC() {}

  // ------------------------------------------------------------------ entry points

  /** Calls method `name` on a new instance of `cls` with the parsed args and checks the result. */
  public static void check(Class<?> cls, String name, String[] args, String expected, boolean anyOrder) throws Throwable {
    Method m = pickMethod(cls, name, args.length);
    m.setAccessible(true);
    Object target = Modifier.isStatic(m.getModifiers()) ? null : newInstance(cls);
    Type[] types = m.getGenericParameterTypes();
    Object[] values = new Object[args.length];
    for (int i = 0; i < args.length; i++) values[i] = convert(parse(args[i]), types[i]);
    Object result;
    try {
      result = m.invoke(target, values);
    } catch (java.lang.reflect.InvocationTargetException e) {
      throw e.getCause();
    }
    // In-place problems (void return) are checked against the first argument.
    Object actual = m.getReturnType() == void.class ? values[0] : result;
    compare(expected, actual, anyOrder, describeCall(name, args));
  }

  /** Design problems: ops = ["LRUCache","put",...], args = [[2],[1,1],...], expected = [null,null,...]. */
  public static void design(String opsJson, String argsJson, String expectedJson) throws Throwable {
    List<?> ops = (List<?>) parse(opsJson);
    List<?> args = (List<?>) parse(argsJson);
    List<?> expected = (List<?>) parse(expectedJson);
    Class<?> cls = Class.forName((String) ops.get(0));
    List<?> ctorArgs = (List<?>) args.get(0);
    Constructor<?> ctor = null;
    for (Constructor<?> c : cls.getDeclaredConstructors()) if (c.getParameterCount() == ctorArgs.size()) ctor = c;
    if (ctor == null) throw new AssertionFailedError("No constructor of " + cls.getSimpleName() + " takes " + ctorArgs.size() + " argument(s)");
    ctor.setAccessible(true);
    Object obj = ctor.newInstance(convertAll(ctorArgs, ctor));
    for (int i = 1; i < ops.size(); i++) {
      String op = (String) ops.get(i);
      List<?> a = (List<?>) args.get(i);
      Method m = pickMethod(cls, op, a.size());
      m.setAccessible(true);
      Object res;
      try {
        res = m.invoke(obj, convertAll(a, m));
      } catch (java.lang.reflect.InvocationTargetException e) {
        throw e.getCause();
      }
      Object exp = i < expected.size() ? expected.get(i) : null;
      if (m.getReturnType() == void.class || exp == null) continue;
      String call = op + "(" + toJson(a).replaceAll("^\\[|\\]$", "") + ")";
      if (!same(exp, normalize(res), false)) {
        throw new AssertionFailedError("call #" + i + " " + call + " ==> expected: <" + toJson(exp) + "> but was: <" + toJson(res) + ">");
      }
    }
  }

  // ------------------------------------------------------------------ reflection helpers

  static Method pickMethod(Class<?> cls, String name, int argc) {
    for (Class<?> c = cls; c != null; c = c.getSuperclass())
      for (Method m : c.getDeclaredMethods())
        if (m.getName().equals(name) && m.getParameterCount() == argc) return m;
    throw new AssertionFailedError("No method " + name + " with " + argc + " parameter(s) in " + cls.getSimpleName());
  }

  static Object newInstance(Class<?> cls) throws Exception {
    Constructor<?> c = cls.getDeclaredConstructor();
    c.setAccessible(true);
    return c.newInstance();
  }

  static Object[] convertAll(List<?> raw, Executable e) {
    Type[] types = e.getGenericParameterTypes();
    Object[] out = new Object[raw.size()];
    for (int i = 0; i < out.length; i++) out[i] = convert(raw.get(i), types[i]);
    return out;
  }

  static String describeCall(String name, String[] args) {
    String joined = String.join(", ", args);
    if (joined.length() > 120) joined = joined.substring(0, 117) + "...";
    return name + "(" + joined + ")";
  }

  // ------------------------------------------------------------------ parsing (LeetCode literal syntax)

  /** Parses numbers, "strings", 'c', true/false/null and [nested, arrays]. Bare words become strings. */
  public static Object parse(String s) {
    Parser p = new Parser(s.trim());
    Object v = p.value();
    return v;
  }

  static final class Parser {
    final String s;
    int i;

    Parser(String s) { this.s = s; }

    void ws() { while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++; }

    Object value() {
      ws();
      if (i >= s.length()) return null;
      char c = s.charAt(i);
      if (c == '[') {
        i++;
        List<Object> list = new ArrayList<>();
        ws();
        if (i < s.length() && s.charAt(i) == ']') { i++; return list; }
        while (true) {
          list.add(value());
          ws();
          if (i >= s.length()) break;
          char d = s.charAt(i++);
          if (d == ']') break;
        }
        return list;
      }
      if (c == '"' || c == '\'') {
        StringBuilder sb = new StringBuilder();
        i++;
        while (i < s.length() && s.charAt(i) != c) {
          char ch = s.charAt(i++);
          if (ch == '\\' && i < s.length()) {
            char e = s.charAt(i++);
            sb.append(e == 'n' ? '\n' : e == 't' ? '\t' : e);
          } else sb.append(ch);
        }
        i++;
        return sb.toString();
      }
      int start = i;
      while (i < s.length() && ",]".indexOf(s.charAt(i)) < 0) i++;
      String tok = s.substring(start, i).trim();
      if (tok.equals("null")) return null;
      if (tok.equals("true")) return Boolean.TRUE;
      if (tok.equals("false")) return Boolean.FALSE;
      try {
        if (tok.matches("-?\\d+")) {
          long l = Long.parseLong(tok);
          return l;
        }
        return Double.parseDouble(tok);
      } catch (NumberFormatException e) {
        return tok;
      }
    }
  }

  // ------------------------------------------------------------------ conversion to Java types

  @SuppressWarnings({"unchecked", "rawtypes"})
  static Object convert(Object v, Type t) {
    if (t instanceof Class<?> c) {
      if (c == int.class || c == Integer.class) return v == null ? null : num(v).intValue();
      if (c == long.class || c == Long.class) return v == null ? null : num(v).longValue();
      if (c == double.class || c == Double.class) return v == null ? null : num(v).doubleValue();
      if (c == float.class || c == Float.class) return v == null ? null : num(v).floatValue();
      if (c == short.class || c == Short.class) return v == null ? null : num(v).shortValue();
      if (c == byte.class || c == Byte.class) return v == null ? null : num(v).byteValue();
      if (c == boolean.class || c == Boolean.class) return v;
      if (c == char.class || c == Character.class) return v == null ? null : String.valueOf(v).charAt(0);
      if (c == String.class) return v == null ? null : String.valueOf(v);
      if (c == ListNode.class) return listNode((List<?>) v);
      if (c == TreeNode.class) return treeNode((List<?>) v);
      if (c.isArray()) {
        if (v == null) return null;
        if (v instanceof String str && c.getComponentType() == char.class) return str.toCharArray();
        List<?> l = (List<?>) v;
        Object arr = Array.newInstance(c.getComponentType(), l.size());
        for (int k = 0; k < l.size(); k++) Array.set(arr, k, convert(l.get(k), c.getComponentType()));
        return arr;
      }
      if (c == Object.class) return v;
      if (List.class.isAssignableFrom(c) || c == Collection.class) return new ArrayList<>((List<?>) v);
      throw new AssertionFailedError("Can't build an argument of type " + c.getSimpleName() + " from example text");
    }
    if (t instanceof ParameterizedType pt) {
      Class<?> raw = (Class<?>) pt.getRawType();
      Type[] targs = pt.getActualTypeArguments();
      if (Collection.class.isAssignableFrom(raw) || raw == Iterable.class) {
        Collection out;
        if (Set.class.isAssignableFrom(raw)) out = new HashSet<>();
        else if (Queue.class.isAssignableFrom(raw) && !List.class.isAssignableFrom(raw)) out = new ArrayDeque<>();
        else out = new ArrayList<>();
        if (v == null) return null;
        for (Object e : (List<?>) v) out.add(convert(e, targs[0]));
        return out;
      }
      if (Map.class.isAssignableFrom(raw)) throw new AssertionFailedError("Map arguments are not supported in generated tests");
    }
    throw new AssertionFailedError("Unsupported parameter type " + t.getTypeName());
  }

  static Number num(Object v) {
    if (v instanceof Number n) return n;
    if (v instanceof String s) return Double.parseDouble(s);
    if (v instanceof Boolean b) return b ? 1 : 0;
    throw new AssertionFailedError("Expected a number but got " + v);
  }

  static ListNode listNode(List<?> l) {
    if (l == null) return null;
    ListNode dummy = new ListNode(0), cur = dummy;
    for (Object o : l) {
      cur.next = new ListNode(num(o).intValue());
      cur = cur.next;
    }
    return dummy.next;
  }

  static TreeNode treeNode(List<?> l) {
    if (l == null || l.isEmpty() || l.get(0) == null) return null;
    TreeNode root = new TreeNode(num(l.get(0)).intValue());
    ArrayDeque<TreeNode> q = new ArrayDeque<>();
    q.add(root);
    int i = 1;
    while (!q.isEmpty() && i < l.size()) {
      TreeNode n = q.poll();
      if (i < l.size() && l.get(i) != null) { n.left = new TreeNode(num(l.get(i)).intValue()); q.add(n.left); }
      i++;
      if (i < l.size() && l.get(i) != null) { n.right = new TreeNode(num(l.get(i)).intValue()); q.add(n.right); }
      i++;
    }
    return root;
  }

  // ------------------------------------------------------------------ normalising results

  /** Converts any result into the same shape parse() produces (Lists, Longs, Doubles, Strings...). */
  public static Object normalize(Object o) {
    if (o == null) return null;
    if (o instanceof Integer || o instanceof Short || o instanceof Byte) return ((Number) o).longValue();
    if (o instanceof Float f) return f.doubleValue();
    if (o instanceof Character ch) return String.valueOf(ch);
    if (o instanceof Number || o instanceof Boolean || o instanceof String) return o;
    if (o instanceof ListNode n) {
      List<Object> out = new ArrayList<>();
      IdentityHashMap<Object, Boolean> seen = new IdentityHashMap<>();
      while (n != null && seen.put(n, true) == null && out.size() < 100000) { out.add((long) n.val); n = n.next; }
      return out;
    }
    if (o instanceof TreeNode t) {
      List<Object> out = new ArrayList<>();
      ArrayDeque<TreeNode> q = new ArrayDeque<>();
      List<TreeNode> level = new ArrayList<>();
      level.add(t);
      while (!level.isEmpty()) {
        List<TreeNode> next = new ArrayList<>();
        for (TreeNode x : level) {
          if (x == null) { out.add(null); continue; }
          out.add((long) x.val);
          next.add(x.left);
          next.add(x.right);
        }
        boolean any = false;
        for (TreeNode x : next) if (x != null) { any = true; break; }
        level = any ? next : new ArrayList<>();
      }
      while (!out.isEmpty() && out.get(out.size() - 1) == null) out.remove(out.size() - 1);
      return out;
    }
    if (o.getClass().isArray()) {
      if (o instanceof char[] cs) {
        List<Object> out = new ArrayList<>();
        for (char c : cs) out.add(String.valueOf(c));
        return out;
      }
      List<Object> out = new ArrayList<>();
      for (int i = 0; i < Array.getLength(o); i++) out.add(normalize(Array.get(o, i)));
      return out;
    }
    if (o instanceof Iterable<?> it) {
      List<Object> out = new ArrayList<>();
      for (Object e : it) out.add(normalize(e));
      return out;
    }
    if (o instanceof Map<?, ?> m) {
      Map<String, Object> out = new LinkedHashMap<>();
      for (Map.Entry<?, ?> e : m.entrySet()) out.put(String.valueOf(e.getKey()), normalize(e.getValue()));
      return out;
    }
    return String.valueOf(o);
  }

  public static String toJson(Object o) {
    Object n = normalize(o);
    StringBuilder sb = new StringBuilder();
    write(sb, n);
    return sb.toString();
  }

  static void write(StringBuilder sb, Object n) {
    if (n == null) sb.append("null");
    else if (n instanceof String s) sb.append('"').append(s.replace("\"", "\\\"")).append('"');
    else if (n instanceof Double d) {
      if (d == Math.rint(d) && Math.abs(d) < 1e15) sb.append(String.format("%.5f", d));
      else sb.append(String.format("%.5f", d));
    } else if (n instanceof List<?> l) {
      sb.append('[');
      for (int i = 0; i < l.size(); i++) {
        if (i > 0) sb.append(',');
        if (sb.length() > 4000) { sb.append("..."); break; }
        write(sb, l.get(i));
      }
      sb.append(']');
    } else sb.append(n);
  }

  // ------------------------------------------------------------------ comparison

  static void compare(String expectedText, Object actual, boolean anyOrder, String call) {
    Object exp = parse(expectedText);
    Object act = normalize(actual);
    if (!same(exp, act, anyOrder)) {
      StringBuilder a = new StringBuilder();
      write(a, act);
      StringBuilder e = new StringBuilder();
      write(e, exp);
      throw new AssertionFailedError(call + " ==> expected: <" + e + "> but was: <" + a + ">");
    }
  }

  static boolean same(Object exp, Object act, boolean anyOrder) {
    if (exp == null || act == null) return exp == act || (exp == null && act instanceof List<?> l && l.isEmpty());
    if (exp instanceof Number a && act instanceof Number b) {
      if (a instanceof Long && b instanceof Long) return a.longValue() == b.longValue();
      double x = a.doubleValue(), y = b.doubleValue();
      return Math.abs(x - y) <= 1e-5 * Math.max(1, Math.abs(x));
    }
    if (exp instanceof Boolean && act instanceof Boolean) return exp.equals(act);
    if (exp instanceof String a && act instanceof String b) return a.equals(b);
    // A single-character expected string vs a char result was normalised to String already.
    if (exp instanceof List<?> el && act instanceof List<?> al) {
      if (el.size() != al.size()) return false;
      if (!anyOrder) {
        for (int i = 0; i < el.size(); i++) if (!same(el.get(i), al.get(i), false)) return false;
        return true;
      }
      List<Object> es = new ArrayList<>(el), as = new ArrayList<>(al);
      Comparator<Object> byKey = Comparator.comparing(LC::canonical);
      es.sort(byKey);
      as.sort(byKey);
      for (int i = 0; i < es.size(); i++) if (!same(es.get(i), as.get(i), false)) return false;
      return true;
    }
    return Objects.equals(String.valueOf(exp), String.valueOf(act));
  }

  static String canonical(Object o) {
    StringBuilder sb = new StringBuilder();
    write(sb, o instanceof Long l ? (Object) l.doubleValue() : o);
    return sb.toString();
  }
}
