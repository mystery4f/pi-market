/**
 * The real theme, loaded once per test worker: `rawKeyHint` formats through the global theme,
 * so a unit test that renders a footer needs it initialised like pi does at startup.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */
import { initTheme } from "@earendil-works/pi-coding-agent";

// No watcher: a test run should not leave a file watch behind on the theme directory.
initTheme("dark", false);
