import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Runs every @Test method of the given class and prints one JSON result per line,
 * each prefixed with a marker so the server can separate them from user output.
 * Usage: java TestRunner fully.qualified.TestClass [perTestTimeoutMs]
 */
public class TestRunner {
  static final String MARK = "@@RESULT@@";

  public static void main(String[] args) throws Exception {
    PrintStream realOut = System.out;
    Class<?> cls = Class.forName(args[0]);
    long timeout = args.length > 1 ? Long.parseLong(args[1]) : 5000;

    List<Method> tests = new ArrayList<>();
    List<Method> before = new ArrayList<>();
    List<Method> after = new ArrayList<>();
    for (Method m : cls.getDeclaredMethods()) {
      m.setAccessible(true);
      if (m.isAnnotationPresent(Test.class)) tests.add(m);
      if (m.isAnnotationPresent(BeforeEach.class)) before.add(m);
      if (m.isAnnotationPresent(AfterEach.class)) after.add(m);
    }
    // Keep source order as best we can: JVM order is unspecified, so sort by name with natural numbers.
    tests.sort(Comparator.comparing(TestRunner::naturalKey));

    for (Method m : tests) {
      String name = m.isAnnotationPresent(DisplayName.class) ? m.getAnnotation(DisplayName.class).value() : m.getName();
      if (m.isAnnotationPresent(Disabled.class)) {
        emit(realOut, m.getName(), name, "skipped", "Disabled", "", 0);
        continue;
      }
      ByteArrayOutputStream buf = new ByteArrayOutputStream();
      PrintStream capture = new PrintStream(buf, true, StandardCharsets.UTF_8);
      final Throwable[] error = new Throwable[1];
      long start = System.nanoTime();
      Thread t = new Thread(() -> {
        System.setOut(capture);
        try {
          var ctor = cls.getDeclaredConstructor();
          ctor.setAccessible(true);
          Object inst = ctor.newInstance();
          for (Method b : before) b.invoke(inst);
          try {
            if (Modifier.isStatic(m.getModifiers())) m.invoke(null); else m.invoke(inst);
          } finally {
            for (Method a : after) a.invoke(inst);
          }
        } catch (InvocationTargetException e) {
          error[0] = e.getCause();
        } catch (Throwable e) {
          error[0] = e;
        }
      });
      t.setDaemon(true);
      t.start();
      t.join(timeout);
      long ms = (System.nanoTime() - start) / 1_000_000;
      System.setOut(realOut);
      String out = buf.toString(StandardCharsets.UTF_8);
      if (out.length() > 4000) out = out.substring(0, 4000) + "\n...(output truncated)";
      if (t.isAlive()) {
        emit(realOut, m.getName(), name, "timeout", "Timed out after " + timeout + " ms (infinite loop?)", out, ms);
        continue;
      }
      Throwable e = error[0];
      if (e == null) emit(realOut, m.getName(), name, "passed", "", out, ms);
      else if (e instanceof AssertionError) emit(realOut, m.getName(), name, "failed", String.valueOf(e.getMessage()), out, ms);
      else emit(realOut, m.getName(), name, "error", describe(e, cls.getPackageName()), out, ms);
    }
    realOut.flush();
    System.exit(0);
  }

  static String naturalKey(Method m) {
    // pad digit runs so test2 sorts before test10
    return m.getName().replaceAll("(\\d+)", "0000000000$1").replaceAll("0*(\\d{10})", "$1");
  }

  static String describe(Throwable e, String pkg) {
    StringBuilder sb = new StringBuilder(e.toString());
    int shown = 0;
    for (StackTraceElement el : e.getStackTrace()) {
      String c = el.getClassName();
      if (c.startsWith("java.") || c.startsWith("jdk.") || c.startsWith("TestRunner") || c.startsWith("org.junit")) continue;
      sb.append("\n    at ").append(el);
      if (++shown >= 6) break;
    }
    return sb.toString();
  }

  static void emit(PrintStream out, String method, String name, String status, String message, String stdout, long ms) {
    out.println(MARK + "{\"method\":" + q(method) + ",\"name\":" + q(name) + ",\"status\":" + q(status)
        + ",\"message\":" + q(message) + ",\"stdout\":" + q(stdout) + ",\"ms\":" + ms + "}");
  }

  static String q(String s) {
    if (s == null) return "null";
    StringBuilder sb = new StringBuilder("\"");
    for (char c : s.toCharArray()) {
      switch (c) {
        case '"': sb.append("\\\""); break;
        case '\\': sb.append("\\\\"); break;
        case '\n': sb.append("\\n"); break;
        case '\r': sb.append("\\r"); break;
        case '\t': sb.append("\\t"); break;
        default:
          if (c < 0x20) sb.append(String.format("\\u%04x", (int) c)); else sb.append(c);
      }
    }
    return sb.append('"').toString();
  }

}
