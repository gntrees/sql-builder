import { runOurs } from "../src/demo/ours.ts";
import { runTheirs } from "../src/demo/theirs.ts";
import { defaultState, nextState, type DemoState } from "../src/demo/state.ts";

const failures: string[] = [];
let checked = 0;

function compare(label: string, state: DemoState): void {
  checked += 1;
  let ours;
  let theirs;
  try {
    ours = runOurs(state);
  } catch (error) {
    failures.push(`${label}: sql-builder threw ${(error as Error).message}`);
    return;
  }
  try {
    theirs = runTheirs(state);
  } catch (error) {
    failures.push(`${label}: drizzle threw ${(error as Error).message}`);
    return;
  }

  if (ours.sql !== theirs.sql || JSON.stringify(ours.params) !== JSON.stringify(theirs.params)) {
    failures.push(
      [
        `${label}: mismatch`,
        `  sql-builder: ${ours.sql} ${JSON.stringify(ours.params)}`,
        `  drizzle:     ${theirs.sql} ${JSON.stringify(theirs.params)}`,
      ].join("\n"),
    );
  }
}

const dialects = ["postgres", "mysql", "sqlite"] as const;

for (const dialect of dialects) {
  for (const table of ["users", "posts"] as const) {
    const base = { ...defaultState(table), dialect };

    compare(`${dialect}/${table}/default`, base);
    compare(`${dialect}/${table}/no-where`, nextState(base, { where: null }));

    const subset = base.columns.slice(0, 2);
    compare(`${dialect}/${table}/subset`, nextState(base, { columns: subset }));

    const textColumn = table === "users" ? "name" : "title";
    compare(
      `${dialect}/${table}/like-order-limit`,
      nextState(base, {
        where: { column: textColumn, op: "like", value: "A%" },
        order: { column: textColumn, dir: "desc" },
        limit: 5,
      }),
    );

    compare(
      `${dialect}/${table}/limit`,
      nextState(base, { where: null, limit: 1 }),
    );
  }

  compare(
    `${dialect}/users/is-null`,
    nextState({ ...defaultState("users"), dialect }, { where: { column: "age", op: "isNull", value: "" } }),
  );
  compare(
    `${dialect}/users/bool`,
    nextState({ ...defaultState("users"), dialect }, { where: { column: "active", op: "eq", value: "false" } }),
  );
  compare(
    `${dialect}/users/role`,
    nextState({ ...defaultState("users"), dialect }, { where: { column: "role", op: "eq", value: "admin" } }),
  );
}

if (failures.length > 0) {
  console.error(`demo check failed (${failures.length}/${checked} states):`);
  for (const failure of failures) console.error(failure);
  process.exit(1);
}

console.log(`demo check: ${checked} query states match drizzle-orm@0.44.4`);
