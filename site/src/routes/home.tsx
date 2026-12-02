import { DemoIsland } from "~/demo/island";

const DIALECTS = [
  {
    name: "Postgres",
    sql: `select "id" from "users" where "users"."id" = $1`,
    params: "int:1",
  },
  {
    name: "MySQL",
    sql: "select `id` from `users` where `users`.`id` = ?",
    params: "int:1",
  },
  {
    name: "SQLite",
    sql: `select "id" from "users" where "users"."id" = ?`,
    params: "int:1",
  },
];

export default function Home() {
  return (
    <div class="home">
      <section class="hero">
        <p class="eyebrow">Drizzle-compatible · sourced in Lingua Tungga</p>
        <h1>
          Write the query once.
          <br />
          Prove the bytes.
        </h1>
        <p class="hero__lede">
          sql-builder is a SQL builder and schema codegen with a single source. It emits
          TypeScript, Python, and Go that produce the same SQL and parameters as{" "}
          <code>drizzle-orm@0.44.4</code> — checked case by case, not asserted in prose.
        </p>
        <div class="hero__actions">
          <a class="button" href="/docs/what-is-sql-builder/">
            Read the introduction
          </a>
          <a class="button button--ghost" href="https://github.com/gntrees/sql-builder">
            Source on GitHub
          </a>
        </div>
      </section>

      <section class="proof" aria-labelledby="proof-title">
        <div class="proof__head">
          <h2 id="proof-title">Both engines, in your browser</h2>
          <p>
            Change the query. The left side is this repository's TypeScript port; the right side is{" "}
            <code>drizzle-orm@0.44.4</code>. They should never differ — not by a character, not by a
            parameter.
          </p>
        </div>
        <DemoIsland />
      </section>

      <section class="pipeline" aria-label="The pipeline">
        <article class="stage">
          <p class="stage__index">01</p>
          <h2 class="stage__title">Schema in</h2>
          <p class="stage__body">
            Prisma introspects the database. DMMF becomes <code>schema.json</code>, a versioned
            intermediate representation — not a copy of Prisma, just the facts codegen needs.
          </p>
          <pre class="stage__code"><code>{`{
  "model": "users",
  "columns": [
    { "name": "id", "type": "Int",
      "default": { "kind": "autoincrement" } },
    { "name": "name", "type": "Str" },
    { "name": "age", "type": "Int" }
  ]
}`}</code></pre>
        </article>

        <article class="stage">
          <p class="stage__index">02</p>
          <h2 class="stage__title">One source</h2>
          <p class="stage__body">
            The builder is written once in <code>.lt</code>, then emitted per target. The
            TypeScript surface reads like Drizzle because it is the same semantics, ported —
            not a wrapper around it.
          </p>
          <pre class="stage__code"><code>{`import { eq } from "drizzle-orm";

db.select()
  .from(users)
  .where(eq(users.id, 1));`}</code></pre>
        </article>

        <article class="stage">
          <p class="stage__index">03</p>
          <h2 class="stage__title">Same bytes out</h2>
          <p class="stage__body">
            Every case is rendered for three dialects and compared against the recorded
            Drizzle output. Parameters are bound, never inlined.
          </p>
          <ul class="dialects">
            {DIALECTS.map((dialect) => (
              <li>
                <span class="dialects__name">{dialect.name}</span>
                <code class="dialects__sql">{dialect.sql}</code>
                <span class="dialects__params">params: {dialect.params}</span>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section class="claim">
        <h2>The claim is the product</h2>
        <p>
          A port that cannot be compared is not a port. The parity gallery runs 41 cases
          across 3 targets and 3 dialects, plus a database roundtrip, and fails the build
          when a single byte differs.
        </p>
        <dl class="numbers">
          <div>
            <dt>Parity cases</dt>
            <dd>41</dd>
          </div>
          <div>
            <dt>Targets</dt>
            <dd>3</dd>
          </div>
          <div>
            <dt>Dialects</dt>
            <dd>3</dd>
          </div>
          <div>
            <dt>Allowed drift</dt>
            <dd>0</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
