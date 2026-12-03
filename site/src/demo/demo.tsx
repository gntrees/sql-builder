import { For, Show, createMemo, createSignal } from "solid-js";
import type { JSX } from "@solidjs/web";
import { runOurs, type Query } from "./ours";
import { runTheirs } from "./theirs";
import {
  TABLES,
  DEFAULT_STATE,
  columnMeta,
  defaultInputValue,
  nextState,
  type ColumnMeta,
  type DemoState,
  type Dialect,
  type Op,
  type TableName,
} from "./state";

type Outcome = { ok: true; query: Query } | { ok: false; message: string };

function safely(run: () => Query): Outcome {
  try {
    return { ok: true, query: run() };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

function same(a: Outcome, b: Outcome): boolean {
  if (!a.ok || !b.ok) return false;
  return a.query.sql === b.query.sql && JSON.stringify(a.query.params) === JSON.stringify(b.query.params);
}

const DIALECTS: { id: Dialect; label: string }[] = [
  { id: "postgres", label: "Postgres" },
  { id: "mysql", label: "MySQL" },
  { id: "sqlite", label: "SQLite" },
];

const TABLES_UI: { id: TableName; label: string }[] = [
  { id: "users", label: "users" },
  { id: "posts", label: "posts" },
];

const OPS: { id: Op; label: string }[] = [
  { id: "eq", label: "=" },
  { id: "gt", label: ">" },
  { id: "lt", label: "<" },
  { id: "like", label: "like" },
  { id: "isNull", label: "is null" },
];

function formatParam(value: unknown): string {
  if (typeof value === "bigint") return value.toString();
  return JSON.stringify(value) ?? String(value);
}

function Params(props: { params: unknown[] }) {
  return (
    <p class="query__params">
      <span>params</span>{" "}
      <code>
        [
        <For each={props.params}>
          {(value, index) => (
            <>
              {index() > 0 ? ", " : ""}
              <span data-type={typeof value}>{formatParam(value)}</span>
            </>
          )}
        </For>
        ]
      </code>
    </p>
  );
}

function Panel(props: { title: string; note: string; outcome: Outcome; tone: "ours" | "theirs" }) {
  return (
    <section class="query" data-panel={props.tone}>
      <header class="query__head">
        <p class="query__title">{props.title}</p>
        <span>{props.note}</span>
      </header>
      <Show
        when={props.outcome.ok ? props.outcome : null}
        fallback={<p class="query__error">{(props.outcome as { message: string }).message}</p>}
      >
        {(outcome) => (
          <>
            <pre class="query__sql">
              <code>{outcome().query.sql}</code>
            </pre>
            <Params params={outcome().query.params} />
          </>
        )}
      </Show>
    </section>
  );
}

function ColumnPicker(props: {
  state: DemoState;
  onToggle: (name: string) => void;
}) {
  return (
    <fieldset class="control control--columns">
      <legend>Columns</legend>
      <div class="chips">
        <For each={TABLES[props.state.table].columns}>
          {(column) => {
            const active = () => props.state.columns.includes(column.name);
            return (
              <button
                type="button"
                class="chip"
                aria-pressed={active() ? "true" : "false"}
                onClick={() => props.onToggle(column.name)}
              >
                {column.label}
              </button>
            );
          }}
        </For>
      </div>
    </fieldset>
  );
}

export default function Demo(): JSX.Element {
  const [state, setState] = createSignal<DemoState>(DEFAULT_STATE);

  const ours = createMemo(() => safely(() => runOurs(state())));
  const theirs = createMemo(() => safely(() => runTheirs(state())));

  function update(patch: Partial<DemoState>) {
    setState((current) => nextState(current, patch));
  }

  function setTable(table: TableName) {
    update({ table });
  }

  function toggleColumn(name: string) {
    const columns = state().columns;
    const next = columns.includes(name) ? columns.filter((item) => item !== name) : [...columns, name];
    if (next.length === 0) return;
    update({ columns: next });
  }

  const whereMeta = createMemo<ColumnMeta | undefined>(() => {
    const filter = state().where;
    return filter ? columnMeta(state().table, filter.column) : undefined;
  });

  const editableColumns = createMemo(() => TABLES[state().table].columns.filter((column) => column.input !== "none"));

  function setWhereColumn(name: string) {
    const meta = columnMeta(state().table, name);
    if (!meta) return;
    update({ where: { column: name, op: meta.ops[0] ?? "eq", value: defaultInputValue(meta) } });
  }

  function setWhereOp(op: Op) {
    const filter = state().where;
    if (!filter) return;
    update({ where: { ...filter, op } });
  }

  function setWhereValue(value: string) {
    const filter = state().where;
    if (!filter) return;
    update({ where: { ...filter, value } });
  }

  return (
    <div class="demo" data-demo-ready="true">
      <div class="demo__bar">
        <div class="control control--inline">
          <span class="control__label">Table</span>
          <div class="segmented">
            <For each={TABLES_UI}>
              {(entry) => (
                <button
                  type="button"
                  aria-pressed={state().table === entry.id ? "true" : "false"}
                  onClick={() => setTable(entry.id)}
                >
                  {entry.label}
                </button>
              )}
            </For>
          </div>
        </div>

        <div class="control control--inline">
          <span class="control__label">Dialect</span>
          <div class="segmented">
            <For each={DIALECTS}>
              {(entry) => (
                <button
                  type="button"
                  aria-pressed={state().dialect === entry.id ? "true" : "false"}
                  onClick={() => update({ dialect: entry.id })}
                >
                  {entry.label}
                </button>
              )}
            </For>
          </div>
        </div>

        <Show when={state().where}>
          {(filter) => (
            <button
              type="button"
              class="linkish"
              onClick={() => update({ where: null })}
            >
              Clear WHERE
            </button>
          )}
        </Show>
      </div>

      <div class="demo__controls">
        <ColumnPicker state={state()} onToggle={toggleColumn} />

        <fieldset class="control">
          <legend>Where</legend>
          <div class="control__row">
            <Show
              when={state().where}
              fallback={
                <button type="button" class="linkish" onClick={() => setWhereColumn("id")}>
                  Add condition
                </button>
              }
            >
              {(filter) => (
                <>
                  <label class="visually-hidden" for="where-column">
                    Column
                  </label>
                  <select
                    id="where-column"
                    value={filter().column}
                    onChange={(event) => setWhereColumn(event.currentTarget.value)}
                  >
                    <For each={TABLES[state().table].columns}>
                      {(column) => <option value={column.name}>{column.label}</option>}
                    </For>
                  </select>

                  <label class="visually-hidden" for="where-op">
                    Operator
                  </label>
                  <select
                    id="where-op"
                    value={filter().op}
                    onChange={(event) => setWhereOp(event.currentTarget.value as Op)}
                  >
                    <For each={whereMeta()?.ops ?? OPS.map((op) => op.id)}>
                      {(op) => <option value={op}>{OPS.find((entry) => entry.id === op)?.label ?? op}</option>}
                    </For>
                  </select>

                  <Show when={filter().op !== "isNull"}>
                    <Show
                      when={whereMeta()?.input === "boolean"}
                      fallback={
                        <input
                          type={whereMeta()?.input === "number" ? "number" : "text"}
                          value={filter().value}
                          aria-label="Value"
                          onInput={(event) => setWhereValue(event.currentTarget.value)}
                        />
                      }
                    >
                      <select
                        value={filter().value}
                        aria-label="Value"
                        onChange={(event) => setWhereValue(event.currentTarget.value)}
                      >
                        <option value="true">true</option>
                        <option value="false">false</option>
                      </select>
                    </Show>
                  </Show>
                </>
              )}
            </Show>
          </div>
        </fieldset>

        <fieldset class="control">
          <legend>Order and limit</legend>
          <div class="control__row">
            <label class="visually-hidden" for="order-column">
              Order column
            </label>
            <select
              id="order-column"
              value={state().order?.column ?? ""}
              onChange={(event) => {
                const value = event.currentTarget.value;
                update({ order: value === "" ? null : { column: value, dir: state().order?.dir ?? "asc" } });
              }}
            >
              <option value="">no order</option>
              <For each={editableColumns()}>
                {(column) => <option value={column.name}>{column.label}</option>}
              </For>
            </select>

            <Show when={state().order}>
              {(order) => (
                <select
                  aria-label="Direction"
                  value={order().dir}
                  onChange={(event) => update({ order: { ...order(), dir: event.currentTarget.value as "asc" | "desc" } })}
                >
                  <option value="asc">asc</option>
                  <option value="desc">desc</option>
                </select>
              )}
            </Show>

            <label class="visually-hidden" for="limit">
              Limit
            </label>
            <input
              id="limit"
              type="number"
              min="0"
              max="100"
              placeholder="no limit"
              value={state().limit ?? ""}
              onInput={(event) => {
                const parsed = Number.parseInt(event.currentTarget.value, 10);
                update({ limit: Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 100) : null });
              }}
            />
          </div>
        </fieldset>
      </div>

      <div class="demo__result">
        <Panel title="sql-builder" note="this repository" outcome={ours()} tone="ours" />
        <Panel title="drizzle-orm@0.44.4" note="the reference" outcome={theirs()} tone="theirs" />
      </div>

      <p class="verdict" aria-live="polite" data-equal={same(ours(), theirs()) ? "true" : "false"}>
        <Show
          when={same(ours(), theirs())}
          fallback={
            <span>
              The two engines disagree for this query. That is a bug in the port, not a feature — the
              parity suite should have caught it.
            </span>
          }
        >
          <span>
            Identical SQL text and parameter list. Both engines run in this browser; nothing is sent
            to a server.
          </span>
        </Show>
      </p>
    </div>
  );
}
