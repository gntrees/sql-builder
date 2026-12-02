import { Dynamic } from "@solidjs/web";
import { Show, createSignal, onSettled, type Component } from "solid-js";
import type { JSX } from "@solidjs/web";
import { runOurs } from "./ours";
import { DEFAULT_STATE } from "./state";

function Preview(props: { sql: string; params: unknown[] }): JSX.Element {
  return (
    <div class="demo demo--preview">
      <section class="query" data-panel="ours">
        <header class="query__head">
          <h4>sql-builder</h4>
          <span>default query</span>
        </header>
        <pre class="query__sql">
          <code>{props.sql}</code>
        </pre>
        <p class="query__params">
          <span>params</span> <code>{JSON.stringify(props.params)}</code>
        </p>
      </section>
      <p class="verdict">
        The live comparison with drizzle-orm loads with JavaScript. The query above is rendered
        without it.
      </p>
    </div>
  );
}

export function DemoIsland(): JSX.Element {
  const [Loaded, setLoaded] = createSignal<Component | null>(null);
  const preview = runOurs(DEFAULT_STATE);

  onSettled(() => {
    void import("./demo").then((module) => {
      setLoaded(() => module.default as Component);
    });
  });

  return (
    <Show when={Loaded()} fallback={<Preview sql={preview.sql} params={preview.params} />}>
      {(component) => <Dynamic component={component()} />}
    </Show>
  );
}
