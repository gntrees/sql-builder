import { For, createSignal } from "solid-js";
import { Highlight } from "~/components/highlight";

const LT_QUERY = `let d = create(postgres())
let q = d.select()
  .fields([users.id, users.name])
  .from(users)
  .inner_join(posts, on(posts_users))
  .where(users.active.eq(true))
  .order_by([users.name.asc()])
  .limit(10)
build(q)`;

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
  users.tableInfo
);`,
  },
  {
    id: "Python",
    extension: "py",
    highlight: "py",
    code: `db = create(postgres())
q = from_(
    select(db),
    users.table_info
)`,
  },
  {
    id: "Go",
    extension: "go",
    highlight: "go",
    code: `db := Create(Postgres())
q := From(
  Select(db),
  users.TableInfo,
)`,
  },
] as const;

const PARAMS = "[true, 10]";

export default function PipelineGraph() {
  const [language, setLanguage] =
    createSignal<(typeof LANGUAGES)[number]["id"]>("TypeScript");
  const [dialect, setDialect] = createSignal<Dialect>("postgres");

  const selectedLanguage = () =>
    LANGUAGES.find((item) => item.id === language()) ?? LANGUAGES[0];
  const selectedDialect = () =>
    DIALECTS.find((item) => item.id === dialect()) ?? DIALECTS[0];
  const queryCode = () =>
    LT_QUERY.replace("create(postgres())", `create(${selectedDialect().lt}())`);
  const targetCode = () => {
    const dialect = selectedDialect();
    return selectedLanguage()
      .code.replaceAll("postgres()", `${dialect.lt}()`)
      .replaceAll("Postgres()", `${dialect.go}()`);
  };

  return (
    <div class="graph" data-visual="pipeline">
      <div class="graph__flow" role="group" aria-label="From schema to rendered SQL">
        <article class="graph__step">
          <span class="graph__step-label">Input schema</span>
          <h3>schema.prisma</h3>
          <pre>
            <Highlight
              lang="prisma"
              code={`model User {\n  id     Int    @id\n  name   String\n  active Boolean\n}`}
            />
          </pre>
        </article>

        <span class="graph__arrow" aria-hidden="true"><span class="graph__arrow-label">lt generate schema</span><span class="graph__arrow-glyph">→</span></span>

        <article class="graph__step">
          <span class="graph__step-label">Generated tables</span>
          <h3>schema_table_users.lt</h3>
          <pre>
            <Highlight
              lang="lt"
              code={`export struct UsersTable {\n  id: IntColumn\n  name: StrColumn\n  active: BoolColumn\n}`}
            />
          </pre>
        </article>

        <span class="graph__arrow" aria-hidden="true"><span class="graph__arrow-label">import into query</span><span class="graph__arrow-glyph">→</span></span>

        <article class="graph__step graph__step--wide">
          <span class="graph__step-label">Lingua Tungga query</span>
          <h3>find-active-users.lt</h3>
          <pre>
            <Highlight lang="lt" code={queryCode()} />
          </pre>
        </article>

        <span class="graph__arrow" aria-hidden="true"><span class="graph__arrow-label">lt compile</span><span class="graph__arrow-glyph">→</span></span>

        <article class="graph__step">
          <span class="graph__step-label">Target API</span>
          <h3>find-active-users.{selectedLanguage().extension}</h3>

          <label class="graph__field">
            <span class="graph__step-label">Language</span>
            <select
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

          <label class="graph__field">
            <span class="graph__step-label">Database</span>
            <select
              value={dialect()}
              onChange={(event) => setDialect(event.currentTarget.value as Dialect)}
            >
              <For each={DIALECTS}>
                {(item) => <option value={item.id}>{item.label}</option>}
              </For>
            </select>
          </label>

          <pre>
            <Highlight lang={selectedLanguage().highlight} code={targetCode()} />
          </pre>
        </article>
      </div>

      <article class="graph__output">
        <div class="graph__output-head">
          <span class="graph__step-label">Rendered SQL</span>
          <h3>{selectedDialect().label}</h3>
        </div>
        <pre>
          <Highlight lang="sql" code={selectedDialect().sql} />
        </pre>
        <p class="graph__params">params {PARAMS}</p>
      </article>
    </div>
  );
}
