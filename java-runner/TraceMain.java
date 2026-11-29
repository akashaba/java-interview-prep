import java.lang.reflect.Constructor;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;

/** Runs one test method so the tracer can record the solution code it calls. */
public class TraceMain {
  public static void main(String[] args) throws Exception {
    Class<?> cls = Class.forName(args[0]);
    Method m = cls.getDeclaredMethod(args[1]);
    m.setAccessible(true);
    Constructor<?> c = cls.getDeclaredConstructor();
    c.setAccessible(true);
    Object inst = c.newInstance();
    try {
      m.invoke(inst);
    } catch (InvocationTargetException e) {
      // A failing assertion still produced a useful trace; nothing to do.
    }
  }
}
