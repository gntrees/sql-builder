import { For, createSignal } from "solid-js";
import { Highlight } from "~/components/highlight";

const LT_QUERY = `users_query :: package {
  db { create } :: import
  dialect { postgres } :: import
  schema_table_users { USERS } :: import
  schema_table_posts { POSTS } :: import
  schema_relations { POSTS_USERS } :: import
  relations { on } :: import
  select { build } :: import

  DB :: create(postgres())
  QUERY :: DB.select()
    .fields([USERS.id, USERS.name])
    .from(USERS)
    .inner_join(POSTS, on(POSTS_USERS))
    .where(USERS.active.eq(true))
    .order_by([USERS.name.asc()])
    .limit(10)
  RESULT :: build(QUERY)
}`;

type Dialect = "postgres" | "mysql" | "sqlite";

const DIALECTS: {
  id: Dialect;
  label: string;
  lt: string;
  go: string;
  sql: string;
}[] = [
  {
    id: "postgres",
    label: "Postgres",
    lt: "postgres",
    go: "Postgres",
    sql: 'select "users"."id", "users"."name" from "users" inner join "posts" on "posts"."user_id" = "users"."id" where "users"."active" = $1 order by "users"."name" asc limit $2',
  },
  {
    id: "mysql",
    label: "MySQL",
    lt: "mysql",
    go: "Mysql",
    sql: "select `users`.`id`, `users`.`name` from `users` inner join `posts` on `posts`.`user_id` = `users`.`id` where `users`.`active` = ? order by `users`.`name` asc limit ?",
  },
  {
    id: "sqlite",
    label: "SQLite",
    lt: "sqlite",
    go: "Sqlite",
    sql: 'select "users"."id", "users"."name" from "users" inner join "posts" on "posts"."user_id" = "users"."id" where "users"."active" = ? order by "users"."name" asc limit ?',
  },
];

const LANGUAGES = [
  {
    id: "TypeScript",
    extension: "ts",
    highlight: "ts",
    code: `const db = create(postgres());
const q = from(
  select(db),
  USERS.tableInfo
);`,
  },
  {
    id: "Python",
    extension: "py",
    highlight: "py",
    code: `db = create(postgres())
q = from_(
    select(db),
    USERS.table_info
)`,
  },
  {
    id: "Go",
    extension: "go",
    highlight: "go",
    code: `db := Create(Postgres())
q := From(
  Select(db),
  Users.TableInfo,
)`,
  },
] as const;

const PARAMS = "[true, 10]";

const STEP = "flex min-w-0 flex-col gap-2.5 rounded-xl border bg-card p-4";
const STEP_LABEL = "font-mono text-[11px] text-muted-foreground";
const CODE_PRE = "overflow-x-auto rounded-lg border border-black/10 bg-[#101013] p-3 font-mono text-[11px] leading-5 text-[#e7e9e7]";

export default function PipelineGraph() {
  const [language, setLanguage] =
    createSignal<(typeof LANGUAGES)[number]["id"]>("TypeScript");
  const [dialect, setDialect] = createSignal<Dialect>("postgres");

  const selectedLanguage = () =>
    LANGUAGES.find((item) => item.id === language()) ?? LANGUAGES[0];
  const selectedDialect = () =>
    DIALECTS.find((item) => item.id === dialect()) ?? DIALECTS[0];
  const queryCode = () =>
    LT_QUERY.replace("dialect { postgres }", `dialect { ${selectedDialect().lt} }`).replace(
      "create(postgres())",
      `create(${selectedDialect().lt}())`,
    );
  const targetCode = () => {
    const currentDialect = selectedDialect();
    return selectedLanguage()
      .code.replaceAll("postgres()", `${currentDialect.lt}()`)
      .replaceAll("Postgres()", `${currentDialect.go}()`);
  };

  return (
    <div class="grid gap-4" data-visual="pipeline">
      <div class="grid items-stretch gap-2 xl:grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,1fr)_4.5rem_minmax(0,1.7fr)_4.5rem_minmax(0,1.3fr)]">
        <article class={STEP}>
          <span class={STEP_LABEL}>Input schema</span>
          <h3 class="font-mono text-sm font-medium">schema.prisma</h3>
          <pre class={CODE_PRE}>
            <Highlight
              lang="prisma"
              code={`model User {\n  id     Int    @id\n  name   String\n  active Boolean\n}`}
            />
          </pre>
        </article>

        <span class="flex items-center gap-2 font-mono text-[11px] text-muted-foreground xl:flex-col xl:justify-center xl:text-center" aria-hidden="true">
          <span>lt generate schema</span>
          <span class="text-base text-brand">→</span>
        </span>

        <article class={STEP}>
          <span class={STEP_LABEL}>Generated tables</span>
          <h3 class="font-mono text-sm font-medium">schema_table_users.lt</h3>
          <pre class={CODE_PRE}>
            <Highlight
              lang="lt"
              code={`export UsersTable :: struct {\n  id: IntColumn\n  name: StrColumn\n  active: BoolColumn\n}`}
            />
          </pre>
        </article>

        <span class="flex items-center gap-2 font-mono text-[11px] text-muted-foreground xl:flex-col xl:justify-center xl:text-center" aria-hidden="true">
          <span>import into query</span>
          <span class="text-base text-brand">→</span>
        </span>

        <article class={STEP}>
          <span class={STEP_LABEL}>Lingua Tungga query</span>
          <h3 class="font-mono text-sm font-medium">find-active-users.lt</h3>
          <pre class={CODE_PRE}>
            <Highlight lang="lt" code={queryCode()} />
          </pre>
        </article>

        <span class="flex items-center gap-2 font-mono text-[11px] text-muted-foreground xl:flex-col xl:justify-center xl:text-center" aria-hidden="true">
          <span>lt compile</span>
          <span class="text-base text-brand">→</span>
        </span>

        <article class={STEP}>
          <span class={STEP_LABEL}>Target API</span>
          <h3 class="font-mono text-sm font-medium">
            find-active-users.{selectedLanguage().extension}
          </h3>

          <label class="grid gap-1.5">
            <span class={STEP_LABEL}>Language</span>
            <select
              class="h-9 w-full rounded-md border border-border bg-background px-2 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
              value={language()}
              onChange={(event) =>
                setLanguage(event.currentTarget.value as (typeof LANGUAGES)[number]["id"])
              }
            >
              <For each={LANGUAGES}>
                {(item) => <option value={item.id}>{item.id}</option>}
              </For>
            </select>
          </label>

          <label class="grid gap-1.5">
            <span class={STEP_LABEL}>Database</span>
            <select
              class="h-9 w-full rounded-md border border-border bg-background px-2 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
              value={dialect()}
              onChange={(event) => setDialect(event.currentTarget.value as Dialect)}
            >
              <For each={DIALECTS}>
                {(item) => <option value={item.id}>{item.label}</option>}
              </For>
            </select>
          </label>

          <pre class={CODE_PRE}>
            <Highlight lang={selectedLanguage().highlight} code={targetCode()} />
          </pre>
        </article>
      </div>

      <article class="grid items-center gap-4 rounded-xl border border-brand bg-card p-4 xl:grid-cols-[11rem_minmax(0,1fr)_auto]">
        <div class="grid gap-1">
          <span class={STEP_LABEL}>Rendered SQL</span>
          <h3 class="font-mono text-sm font-medium">{selectedDialect().label}</h3>
        </div>
        <pre class="min-w-0 overflow-x-auto rounded-lg border border-black/10 bg-[#101013] p-3 font-mono text-[13px] leading-6 text-[#e7e9e7]">
          <Highlight lang="sql" code={selectedDialect().sql} />
        </pre>
        <p class="graph__params whitespace-nowrap font-mono text-xs text-muted-foreground">
          params {PARAMS}
        </p>
      </article>
    </div>
  );
}
