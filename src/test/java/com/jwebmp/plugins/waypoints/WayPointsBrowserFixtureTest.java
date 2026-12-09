package com.jwebmp.plugins.waypoints;

import com.jwebmp.core.Feature;
import com.jwebmp.core.Page;
import com.jwebmp.core.base.html.DivSimple;
import com.jwebmp.core.base.html.interfaces.GlobalFeatures;
import com.jwebmp.core.htmlbuilder.javascript.JavaScriptPart;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Writes the pages the headless-browser specs in {@code src/test/browser} drive in Chrome (run them with
 * {@code node ../../testlib/browser/run.mjs .} after this test).
 * <p>
 * The waypoints plugin contributes only the jQuery Waypoints script: it has no feature or component classes. The page
 * script that registers the waypoints is therefore written by this test through a small, test-only {@link Feature}; the
 * scripts the browser loads are still the ones the plugin and the jquery plugin register.
 */
class WayPointsBrowserFixtureTest {

    /** Test-only feature that renders the given statements as the page script (the plugin has no feature of its own). */
    static final class Script extends Feature<GlobalFeatures, JavaScriptPart<?>, Script> {
        private final String statements;

        Script(String statements) {
            super("WayPointsTestScript");
            this.statements = statements;
        }

        @Override
        protected void assignFunctionsToComponent() {
            addQuery(statements);
        }
    }

    private static DivSimple<?> block(String id, int height) {
        DivSimple<?> div = new DivSimple<>();
        div.setID(id);
        div.addAttribute("style", "height:" + height + "px");
        return div;
    }

    /** Spacers and markers: the markers sit at y = 1200, 2450 and 3700 of the document. */
    private static Page<?> tallPage(String script) {
        Page<?> page = new Page<>();
        DivSimple<?> holder = new DivSimple<>();
        holder.setID("holder");
        holder.addFeature(new Script(script));
        page.getBody().add(block("s0", 1200)).add(block("t1", 50)).add(block("s1", 1200)).add(block("t2", 50))
                .add(block("s2", 1200)).add(block("t3", 50)).add(block("s3", 2000)).add(holder);
        return page;
    }

    @Test
    @DisplayName("Three markers with waypoints registered at different offsets")
    void markers() {
        String script = "window.__log = [];\n"
                + "window.__wps = {};\n"
                + "function log(name) { return function (direction) { window.__log.push(name + ':' + direction); }; }\n"
                + "window.__wps.top = $('#t1').waypoint(log('top'), { offset: 0 })[0];\n"
                + "window.__wps.half = $('#t2').waypoint(log('half'), { offset: '50%' })[0];\n"
                + "window.__wps.px = $('#t3').waypoint(log('px'), { offset: 100 })[0];\n";
        BrowserPages.write("waypoints", tallPage(script));
        java.util.List<String> scripts = BrowserPages.globalScripts();
        int jquery = scripts.indexOf("node_modules/jquery/dist/jquery.js");
        int waypoints = scripts.indexOf("node_modules/waypoints/lib/jquery.waypoints.js");
        assertTrue(jquery >= 0 && waypoints > jquery, "jQuery must be registered, and before waypoints: " + scripts);
    }

    @Test
    @DisplayName("A page that loads the library and registers no waypoint")
    void none() {
        BrowserPages.write("waypoints-none", tallPage("window.__log = [];"));
    }
}
