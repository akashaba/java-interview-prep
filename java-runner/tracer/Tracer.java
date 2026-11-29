import com.sun.jdi.*;
import com.sun.jdi.connect.Connector;
import com.sun.jdi.connect.LaunchingConnector;
import com.sun.jdi.event.*;
import com.sun.jdi.request.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * Records an execution trace: one snapshot per executed line inside the user's classes.
 *
 * Usage: java Tracer <classpath> <testClass> <testMethod> <maxSteps> <classPattern>...
 * Prints a single JSON object on stdout: {"steps":[...], "truncated":bool, "error":...}.
 * Each step: {"line":n, "method":"m", "cls":"C", "depth":d, "vars":{name: value}}.
 * Values: numbers/booleans, {"t":"str","v":..}, {"t":"chr","v":..}, {"t":"arr","v":[..]},
 * {"t":"list","kind":"ArrayList","v":[..]}, {"t":"map","v":[[k,v],..]}, {"t":"set","v":[..]},
 * {"t":"nodes","v":[vals],"ids":[..],"cycle":idx}, {"t":"tree","v":[level order],"ids":[..]},
 * {"t":"ref","id":n,"cls":"ListNode"} (a pointer to a node), {"t":"obj","cls":..}.
 */
public class Tracer {
  static final int MAX_ARRAY = 60, MAX_ROWS = 24, MAX_NODES = 63, MAX_COLLECTION = 40;
  static int maxSteps = 400;
  static List<String> patterns = new ArrayList<>();
  static final StringBuilder out = new StringBuilder();

  public static void main(String[] args) throws Exception {
    String cp = args[0], testClass = args[1], testMethod = args[2];
    maxSteps = Integer.parseInt(args[3]);
    patterns.addAll(Arrays.asList(args).subList(4, args.length));

    LaunchingConnector connector = Bootstrap.virtualMachineManager().defaultConnector();
    Map<String, Connector.Argument> cargs = connector.defaultArguments();
    cargs.get("main").setValue("TraceMain " + testClass + " " + testMethod);
    cargs.get("options").setValue("-cp \"" + cp + "\" -Xss16m -Xmx256m -Dfile.encoding=UTF-8");
    VirtualMachine vm = connector.launch(cargs);
    // Drain the debuggee's output so it can't block on a full pipe.
    drain(vm.process().getInputStream());
    drain(vm.process().getErrorStream());

    List<String> steps = new ArrayList<>();
    boolean truncated = false;
    String error = null;
    EventRequestManager erm = vm.eventRequestManager();
    StepRequest step = null;

    try {
      outer:
      while (true) {
        EventSet set = vm.eventQueue().remove(20_000);
        if (set == null) { error = "timed out"; break; }
        for (Event e : set) {
          if (e instanceof VMStartEvent start) {
            step = erm.createStepRequest(start.thread(), StepRequest.STEP_LINE, StepRequest.STEP_INTO);
            for (String ex : new String[] {"java.*", "javax.*", "jdk.*", "sun.*", "com.sun.*", "org.junit.*", "TraceMain", "TestRunner", "LC", "LC$*"})
              step.addClassExclusionFilter(ex);
            step.setSuspendPolicy(EventRequest.SUSPEND_EVENT_THREAD);
            step.enable();
          } else if (e instanceof StepEvent se) {
            Location loc = se.location();
            String cls = loc.declaringType().name();
            boolean noise = loc.lineNumber() < 1 || cls.contains("$$Lambda")
                || (loc.method().isConstructor() && simple(cls).equals("Solution"));
            if (matches(cls) && !noise) {
              steps.add(snapshot(se.thread(), loc));
              if (steps.size() >= maxSteps) { truncated = true; break outer; }
            }
          } else if (e instanceof VMDeathEvent || e instanceof VMDisconnectEvent) {
            break outer;
          }
        }
        set.resume();
      }
    } catch (VMDisconnectedException ignored) {
      // program finished
    } catch (Throwable t) {
      error = t.toString();
    } finally {
      try { vm.exit(0); } catch (Throwable ignored) {}
    }

    out.append("{\"truncated\":").append(truncated).append(",\"error\":").append(error == null ? "null" : q(error)).append(",\"steps\":[");
    for (int i = 0; i < steps.size(); i++) {
      if (i > 0) out.append(',');
      out.append(steps.get(i));
    }
    out.append("]}");
    PrintStream ps = new PrintStream(new FileOutputStream(FileDescriptor.out), true, StandardCharsets.UTF_8);
    ps.println(out);
  }

  static void drain(InputStream in) {
    Thread t = new Thread(() -> {
      try { in.transferTo(OutputStream.nullOutputStream()); } catch (IOException ignored) {}
    });
    t.setDaemon(true);
    t.start();
  }

  static boolean matches(String cls) {
    for (String p : patterns) {
      if (cls.equals(p) || cls.startsWith(p + "$")) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ snapshots

  static String snapshot(ThreadReference thread, Location loc) throws Exception {
    StringBuilder sb = new StringBuilder();
    int depth = 0;
    for (StackFrame f : thread.frames()) if (matches(f.location().declaringType().name())) depth++;
    StackFrame frame = thread.frame(0);
    sb.append("{\"line\":").append(loc.lineNumber())
        .append(",\"method\":").append(q(loc.method().name()))
        .append(",\"cls\":").append(q(simple(loc.declaringType().name())))
        .append(",\"depth\":").append(depth)
        .append(",\"vars\":{");
    boolean first = true;
    try {
      for (LocalVariable v : frame.visibleVariables()) {
        Value val = frame.getValue(v);
        if (!first) sb.append(',');
        first = false;
        sb.append(q(v.name())).append(':');
        value(sb, val, 0, true);
      }
    } catch (AbsentInformationException ignored) {
      // compiled without -g
    }
    ObjectReference self = frame.thisObject();
    if (self != null && matches(self.referenceType().name())) {
      for (Field f : self.referenceType().allFields()) {
        if (f.isStatic() || f.isSynthetic()) continue;
        if (!first) sb.append(',');
        first = false;
        sb.append(q("this." + f.name())).append(':');
        value(sb, self.getValue(f), 0, true);
      }
    }
    sb.append("}}");
    return sb.toString();
  }

  static String simple(String name) {
    int i = name.lastIndexOf('.');
    return i < 0 ? name : name.substring(i + 1);
  }

  /** topLevel: a ListNode/TreeNode held directly by a variable is drawn as a structure. */
  static void value(StringBuilder sb, Value v, int depth, boolean topLevel) {
    if (v == null) { sb.append("null"); return; }
    if (v instanceof BooleanValue b) { sb.append(b.value()); return; }
    if (v instanceof CharValue c) { sb.append("{\"t\":\"chr\",\"v\":").append(q(String.valueOf(c.value()))).append('}'); return; }
    if (v instanceof DoubleValue d) { num(sb, d.value()); return; }
    if (v instanceof FloatValue f) { num(sb, f.value()); return; }
    if (v instanceof PrimitiveValue p) { sb.append(p.longValue()); return; }
    if (v instanceof StringReference s) {
      String str = s.value();
      if (str.length() > 300) str = str.substring(0, 300) + "...";
      sb.append("{\"t\":\"str\",\"v\":").append(q(str)).append('}');
      return;
    }
    if (v instanceof ArrayReference a) { array(sb, a, depth); return; }
    if (v instanceof ObjectReference o) { object(sb, o, depth, topLevel); return; }
    sb.append(q(v.toString()));
  }

  static void num(StringBuilder sb, double d) {
    if (Double.isNaN(d) || Double.isInfinite(d)) sb.append(q(String.valueOf(d)));
    else sb.append(d);
  }

  static void array(StringBuilder sb, ArrayReference a, int depth) {
    int len = a.length();
    int limit = depth == 0 ? MAX_ARRAY : 30;
    if (depth >= 1 && len > 0 && a.getValue(0) instanceof ArrayReference) limit = MAX_ROWS;
    if (depth >= 2) { sb.append("{\"t\":\"obj\",\"cls\":\"array[").append(len).append("]\"}"); return; }
    sb.append("{\"t\":\"arr\",\"len\":").append(len).append(",\"v\":[");
    List<Value> vals = a.getValues(0, Math.min(len, depth == 0 && len > 0 && a.getValue(0) instanceof ArrayReference ? MAX_ROWS : limit));
    for (int i = 0; i < vals.size(); i++) {
      if (i > 0) sb.append(',');
      value(sb, vals.get(i), depth + 1, false);
    }
    sb.append("]}");
  }

  static Value field(ObjectReference o, String name) {
    Field f = o.referenceType().fieldByName(name);
    return f == null ? null : o.getValue(f);
  }

  static boolean hasFields(ReferenceType t, String... names) {
    for (String n : names) if (t.fieldByName(n) == null) return false;
    return true;
  }

  static void object(StringBuilder sb, ObjectReference o, int depth, boolean topLevel) {
    ReferenceType t = o.referenceType();
    String cls = t.name();
    // StringBuilder / StringBuffer: decode the internal byte buffer (LATIN1 or UTF16) as text
    if (cls.equals("java.lang.StringBuilder") || cls.equals("java.lang.StringBuffer")) {
      try {
        ArrayReference buf = (ArrayReference) field(o, "value");
        int count = ((IntegerValue) field(o, "count")).value();
        Value coderV = field(o, "coder");
        boolean utf16 = coderV instanceof ByteValue b && b.value() == 1;
        int n = Math.min(count, 2000);
        StringBuilder text = new StringBuilder(n);
        if (n > 0) {
          List<Value> bytes = buf.getValues(0, utf16 ? n * 2 : n);
          for (int i = 0; i < n; i++) {
            if (utf16) {
              int hi = ((ByteValue) bytes.get(2 * i)).value() & 0xff, lo = ((ByteValue) bytes.get(2 * i + 1)).value() & 0xff;
              // HotSpot stores UTF16 in the platform's byte order; little-endian on x86/ARM
              text.append((char) ((lo << 8) | hi));
            } else {
              text.append((char) (((ByteValue) bytes.get(i)).value() & 0xff));
            }
          }
        }
        sb.append("{\"t\":\"str\",\"v\":").append(q(text.toString())).append('}');
      } catch (Exception e) {
        sb.append("{\"t\":\"obj\",\"cls\":").append(q(simple(cls))).append('}');
      }
      return;
    }
    // Boxed primitives
    if (cls.startsWith("java.lang.") && t.fieldByName("value") != null && !cls.equals("java.lang.String")) {
      value(sb, field(o, "value"), depth, false);
      return;
    }
    // Linked list node: has val + next pointing to the same type
    if (hasFields(t, "val", "next") && !hasFields(t, "left")) {
      if (!topLevel || depth > 0) { ref(sb, o, cls); return; }
      List<String> vals = new ArrayList<>();
      List<Long> ids = new ArrayList<>();
      int cycle = -1;
      ObjectReference cur = o;
      while (cur != null && vals.size() < MAX_COLLECTION) {
        int seen = ids.indexOf(cur.uniqueID());
        if (seen >= 0) { cycle = seen; break; }
        ids.add(cur.uniqueID());
        StringBuilder vb = new StringBuilder();
        value(vb, field(cur, "val"), depth + 1, false);
        vals.add(vb.toString());
        Value n = field(cur, "next");
        cur = n instanceof ObjectReference r ? r : null;
      }
      sb.append("{\"t\":\"nodes\",\"cls\":").append(q(simple(cls))).append(",\"v\":[").append(String.join(",", vals))
          .append("],\"ids\":").append(ids).append(",\"cycle\":").append(cycle).append('}');
      return;
    }
    // Binary tree node: val + left + right
    if (hasFields(t, "val", "left", "right")) {
      if (!topLevel || depth > 0) { ref(sb, o, cls); return; }
      tree(sb, o, cls);
      return;
    }
    if (depth >= 2) { sb.append("{\"t\":\"obj\",\"cls\":").append(q(simple(cls))).append('}'); return; }
    try {
      if (collection(sb, o, cls, depth)) return;
    } catch (Exception ignored) {
      // fall through to a plain description
    }
    if (t.fieldByName("val") != null || t.fieldByName("children") != null || t.fieldByName("neighbors") != null) {
      ref(sb, o, cls);
      return;
    }
    sb.append("{\"t\":\"obj\",\"cls\":").append(q(simple(cls))).append(",\"id\":").append(o.uniqueID()).append('}');
  }

  static void ref(StringBuilder sb, ObjectReference o, String cls) {
    sb.append("{\"t\":\"ref\",\"id\":").append(o.uniqueID()).append(",\"cls\":").append(q(simple(cls)));
    Value v = field(o, "val");
    if (v instanceof PrimitiveValue || v instanceof StringReference) {
      sb.append(",\"val\":");
      value(sb, v, 3, false);
    }
    sb.append('}');
  }

  static void tree(StringBuilder sb, ObjectReference root, String cls) {
    List<String> vals = new ArrayList<>();
    List<Long> ids = new ArrayList<>();
    List<ObjectReference> level = new ArrayList<>();
    level.add(root);
    int count = 0;
    while (!level.isEmpty() && count < MAX_NODES) {
      List<ObjectReference> next = new ArrayList<>();
      boolean any = false;
      for (ObjectReference n : level) {
        if (n == null) { vals.add("null"); ids.add(0L); continue; }
        StringBuilder vb = new StringBuilder();
        value(vb, field(n, "val"), 3, false);
        vals.add(vb.toString());
        ids.add(n.uniqueID());
        count++;
        Value l = field(n, "left"), r = field(n, "right");
        ObjectReference lo = l instanceof ObjectReference x ? x : null, ro = r instanceof ObjectReference y ? y : null;
        next.add(lo);
        next.add(ro);
        if (lo != null || ro != null) any = true;
      }
      level = any ? next : new ArrayList<>();
    }
    while (!vals.isEmpty() && vals.get(vals.size() - 1).equals("null")) { vals.remove(vals.size() - 1); ids.remove(ids.size() - 1); }
    sb.append("{\"t\":\"tree\",\"cls\":").append(q(simple(cls))).append(",\"v\":[").append(String.join(",", vals)).append("],\"ids\":").append(ids).append('}');
  }

  // ------------------------------------------------------------------ java.util collections (read their internals)

  static boolean collection(StringBuilder sb, ObjectReference o, String cls, int depth) {
    String kind = simple(cls);
    List<Value> items = new ArrayList<>();
    switch (cls) {
      case "java.util.ArrayList", "java.util.Vector", "java.util.Stack" -> {
        Value data = field(o, "elementData");
        int size = ((IntegerValue) (cls.equals("java.util.ArrayList") ? field(o, "size") : field(o, "elementCount"))).value();
        if (data instanceof ArrayReference a) items.addAll(a.getValues(0, Math.min(size, Math.min(a.length(), MAX_COLLECTION))));
        list(sb, kind, items, size, depth);
        return true;
      }
      case "java.util.Arrays$ArrayList" -> {
        ArrayReference a = (ArrayReference) field(o, "a");
        items.addAll(a.getValues(0, Math.min(a.length(), MAX_COLLECTION)));
        list(sb, "List", items, a.length(), depth);
        return true;
      }
      case "java.util.ArrayDeque" -> {
        ArrayReference a = (ArrayReference) field(o, "elements");
        int head = ((IntegerValue) field(o, "head")).value(), tail = ((IntegerValue) field(o, "tail")).value();
        int n = a.length();
        for (int i = head; i != tail && items.size() < MAX_COLLECTION; i = (i + 1) % n) items.add(a.getValue(i));
        list(sb, "ArrayDeque", items, items.size(), depth);
        return true;
      }
      case "java.util.LinkedList" -> {
        Value node = field(o, "first");
        while (node instanceof ObjectReference n && items.size() < MAX_COLLECTION) {
          items.add(field(n, "item"));
          node = field(n, "next");
        }
        list(sb, "LinkedList", items, ((IntegerValue) field(o, "size")).value(), depth);
        return true;
      }
      case "java.util.PriorityQueue" -> {
        ArrayReference a = (ArrayReference) field(o, "queue");
        int size = ((IntegerValue) field(o, "size")).value();
        items.addAll(a.getValues(0, Math.min(size, MAX_COLLECTION)));
        list(sb, "PriorityQueue", items, size, depth);
        return true;
      }
      case "java.util.HashMap", "java.util.LinkedHashMap" -> {
        map(sb, hashEntries(o), kind, depth);
        return true;
      }
      case "java.util.HashSet", "java.util.LinkedHashSet" -> {
        List<Value[]> entries = hashEntries((ObjectReference) field(o, "map"));
        List<Value> keys = new ArrayList<>();
        for (Value[] e : entries) keys.add(e[0]);
        set(sb, keys, depth);
        return true;
      }
      case "java.util.TreeMap" -> {
        List<Value[]> entries = new ArrayList<>();
        inorder((ObjectReference) field(o, "root"), entries);
        map(sb, entries, "TreeMap", depth);
        return true;
      }
      case "java.util.TreeSet" -> {
        ObjectReference m = (ObjectReference) field(o, "m");
        List<Value[]> entries = new ArrayList<>();
        if (m.referenceType().name().equals("java.util.TreeMap")) inorder((ObjectReference) field(m, "root"), entries);
        List<Value> keys = new ArrayList<>();
        for (Value[] e : entries) keys.add(e[0]);
        set(sb, keys, depth);
        return true;
      }
      default -> {
        return false;
      }
    }
  }

  static List<Value[]> hashEntries(ObjectReference map) {
    List<Value[]> out = new ArrayList<>();
    Value table = field(map, "table");
    if (!(table instanceof ArrayReference t)) return out;
    for (Value b : t.getValues()) {
      Value node = b;
      while (node instanceof ObjectReference n && out.size() < MAX_COLLECTION) {
        if (n.referenceType().name().endsWith("TreeNode")) { out.add(new Value[] {field(n, "key"), field(n, "value")}); node = field(n, "next"); continue; }
        out.add(new Value[] {field(n, "key"), field(n, "value")});
        node = field(n, "next");
      }
    }
    return out;
  }

  static void inorder(ObjectReference n, List<Value[]> out) {
    if (n == null || out.size() >= MAX_COLLECTION) return;
    inorder((ObjectReference) field(n, "left"), out);
    if (out.size() < MAX_COLLECTION) out.add(new Value[] {field(n, "key"), field(n, "value")});
    inorder((ObjectReference) field(n, "right"), out);
  }

  static void list(StringBuilder sb, String kind, List<Value> items, int size, int depth) {
    sb.append("{\"t\":\"list\",\"kind\":").append(q(kind)).append(",\"len\":").append(size).append(",\"v\":[");
    for (int i = 0; i < items.size(); i++) {
      if (i > 0) sb.append(',');
      value(sb, items.get(i), depth + 1, false);
    }
    sb.append("]}");
  }

  static void set(StringBuilder sb, List<Value> keys, int depth) {
    sb.append("{\"t\":\"set\",\"v\":[");
    for (int i = 0; i < keys.size(); i++) {
      if (i > 0) sb.append(',');
      value(sb, keys.get(i), depth + 1, false);
    }
    sb.append("]}");
  }

  static void map(StringBuilder sb, List<Value[]> entries, String kind, int depth) {
    sb.append("{\"t\":\"map\",\"kind\":").append(q(kind)).append(",\"v\":[");
    for (int i = 0; i < entries.size(); i++) {
      if (i > 0) sb.append(',');
      sb.append('[');
      value(sb, entries.get(i)[0], depth + 1, false);
      sb.append(',');
      value(sb, entries.get(i)[1], depth + 1, false);
      sb.append(']');
    }
    sb.append("]}");
  }

  static String q(String s) {
    StringBuilder sb = new StringBuilder("\"");
    for (char c : s.toCharArray()) {
      switch (c) {
        case '"' -> sb.append("\\\"");
        case '\\' -> sb.append("\\\\");
        case '\n' -> sb.append("\\n");
        case '\r' -> sb.append("\\r");
        case '\t' -> sb.append("\\t");
        default -> {
          if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
          else sb.append(c);
        }
      }
    }
    return sb.append('"').toString();
  }
}
