import com.jwebmp.core.services.IPageConfigurator;
import com.jwebmp.plugins.waypoints.WayPointsPageConfigurator;

module com.jwebmp.plugins.waypoints {
    requires transitive com.jwebmp.core.base.angular.client;
    requires com.jwebmp.client;
    requires com.jwebmp.core;
    requires com.jwebmp.plugins.jquery;

    exports com.jwebmp.plugins.waypoints;

    provides IPageConfigurator with
            WayPointsPageConfigurator;

    opens com.jwebmp.plugins.waypoints to
            com.google.guice,
            com.jwebmp.core,
            tools.jackson.databind,
            com.jwebmp.core.angular;

    provides com.guicedee.client.services.config.IGuiceScanModuleExclusions with
            com.jwebmp.plugins.waypoints.WayPointsExclusionModule;
    provides com.guicedee.client.services.config.IGuiceScanJarExclusions with
            com.jwebmp.plugins.waypoints.WayPointsExclusionModule;
}
