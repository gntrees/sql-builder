import { generateHydrationScript, renderToString } from "@solidjs/web";
import { App } from "./app";

export function render(url: string) {
  let head = "";
  const body = renderToString(() => <App url={url} />, {
    onHead: (value) => {
      head = value;
    },
  });

  return { body, head, hydrationScript: generateHydrationScript() };
}
