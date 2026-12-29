import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { OpeningScreen } from "./components/OpeningScreen";
import { queryClient } from "./lib/apiCache";

export const getRouter = () => {
  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: OpeningScreen,
  });

  return router;
};
