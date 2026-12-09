package com.jwebmp.plugins.waypoints;

import com.jwebmp.core.Page;
import com.jwebmp.core.base.angular.client.annotations.angularconfig.NgScript;
import com.jwebmp.core.base.angular.client.annotations.angularconfig.NgStyleSheet;
import com.jwebmp.core.base.angular.client.annotations.typescript.TsDependency;
import com.jwebmp.core.services.IPageConfigurator;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class WayPointsPageConfiguratorTest {

    @Test
    void declaresTheWaypointsNpmPackage() {
        TsDependency dependency = WayPointsPageConfigurator.class.getAnnotation(TsDependency.class);
        assertNotNull(dependency);
        assertEquals("waypoints", dependency.value());
        assertEquals("^4.0.1", dependency.version());
    }

    @Test
    void contributesTheJQueryBuildOfWaypointsAfterJQuery() {
        NgScript script = WayPointsPageConfigurator.class.getAnnotation(NgScript.class);
        assertNotNull(script);
        // the jquery.waypoints.js build needs window.jQuery; the zepto and noframework builds live beside it
        assertEquals("node_modules/waypoints/lib/jquery.waypoints.js", script.value());
        // jQuery and jQuery Migrate are registered by the jquery plugin at sort order 1 and 2
        assertTrue(script.sortOrder() > 2, "waypoints must load after jQuery");
        assertEquals(0, WayPointsPageConfigurator.class.getAnnotationsByType(NgStyleSheet.class).length,
                "waypoints ships no stylesheet");
    }

    @Test
    void isDiscoveredThroughTheServiceLoader() {
        var descriptor = WayPointsPageConfigurator.class.getModule().getDescriptor();
        assertNotNull(descriptor, "the plugin must run as a named JPMS module");
        assertEquals("com.jwebmp.plugins.waypoints", descriptor.name());
        boolean provided = descriptor.provides().stream()
                .filter(p -> p.service().equals(IPageConfigurator.class.getName()))
                .anyMatch(p -> p.providers().contains(WayPointsPageConfigurator.class.getName()));
        assertTrue(provided, "module-info must provide WayPointsPageConfigurator as an IPageConfigurator");
        try (var in = WayPointsPageConfigurator.class.getResourceAsStream(
                "/META-INF/services/" + IPageConfigurator.class.getName())) {
            assertNotNull(in);
            assertEquals(WayPointsPageConfigurator.class.getName(), new String(in.readAllBytes()).trim());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Test
    void leavesThePageItIsGivenUntouched() {
        WayPointsPageConfigurator configurator = new WayPointsPageConfigurator();
        Page<?> page = new Page<>();
        String before = page.toString(true);

        assertSame(page, configurator.configure(page));
        assertTrue(configurator.enabled());
        assertEquals(before, page.toString(true), "the script is delivered by the Angular build, not injected into the page");
    }

    @Test
    void excludesItselfFromClasspathScanningButNotOtherLibraries() {
        WayPointsExclusionModule exclusions = new WayPointsExclusionModule();

        assertEquals(Set.of("com.jwebmp.plugins.waypoints"), exclusions.excludeModules());
        Set<String> jars = exclusions.excludeJars();
        assertTrue(jars.contains("waypoints.jar"));
        assertTrue(jars.contains("waypoints-0*.jar"));
        assertTrue(jars.contains("waypoints-9*.jar"));
        assertEquals(11, jars.size(), "the plain jar plus one pattern per leading version digit");
        assertTrue(jars.stream().allMatch(j -> j.startsWith("waypoints")), "only the waypoints jars may be excluded: " + jars);
    }

    @Test
    void exclusionModuleIsRegisteredForBothScanExclusionServices() {
        var provides = WayPointsExclusionModule.class.getModule().getDescriptor().provides();
        for (String service : new String[] {"com.guicedee.client.services.config.IGuiceScanModuleExclusions",
                "com.guicedee.client.services.config.IGuiceScanJarExclusions"}) {
            assertTrue(provides.stream().filter(p -> p.service().equals(service))
                            .anyMatch(p -> p.providers().contains(WayPointsExclusionModule.class.getName())),
                    "not provided for " + service);
        }
    }
}
