import { createRouter } from "@solidjs/router";
import { Shell } from "./components/shell";
import Doc from "./routes/doc";
import Home from "./routes/home";
import NotFound from "./routes/not-found";
import Playground from "./routes/playground";

const routes = [
  { path: "/", component: Home },
  { path: "/playground", component: Playground },
  { path: "/docs/:section/:slug", component: Doc },
  { path: "/docs/:slug", component: Doc },
  { path: "*", component: NotFound },
];

export const Router = createRouter({ routes });

export function App(props: { url?: string }) {
  return (
    <Router url={props.url}>
      {(route) => <Shell>{route.children}</Shell>}
    </Router>
  );
}
