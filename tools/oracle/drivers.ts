// Plain database clients with the `unsafe(sql, params)` shape the oracle tests
// were written against. `options.adapter` is what `recordSql` tags each
// recorded statement with, and what the Rust replay side switches on.
import { Client } from "pg";
import mysql, { type Connection } from "mysql2/promise";

export type DriverOptions = { adapter: "postgres" | "mysql" };

export type Driver = {
  readonly options: DriverOptions;
  unsafe(text: string, params?: unknown[]): Promise<unknown[]>;
  close(): Promise<void>;
};

export function postgresDriver(url: string): Driver {
  let client: Client | undefined;

  async function connection(): Promise<Client> {
    if (!client) {
      client = new Client({ connectionString: url });
      await client.connect();
    }
    return client;
  }

  return {
    options: { adapter: "postgres" },
    async unsafe(text, params) {
      const active = await connection();
      const result = params?.length
        ? await active.query(text, params)
        : await active.query(text);
      return result.rows;
    },
    async close() {
      if (client) await client.end();
    },
  };
}

export function mysqlDriver(url: string): Driver {
  const parsed = new URL(url);
  let connection: Connection | undefined;

  async function active(): Promise<Connection> {
    if (!connection) {
      connection = await mysql.createConnection({
        host: parsed.hostname,
        port: Number(parsed.port || 3306),
        user: decodeURIComponent(parsed.username),
        password: decodeURIComponent(parsed.password),
        database: decodeURIComponent(parsed.pathname.replace(/^\//, "")),
        // The container's default auth plugin needs this over plain TCP.
        allowPublicKeyRetrieval: true,
      });
    }
    return connection;
  }

  return {
    options: { adapter: "mysql" },
    async unsafe(text, params) {
      const client = await active();
      const [rows] = params?.length
        ? await client.query(text, params)
        : await client.query(text);
      return rows as unknown[];
    },
    async close() {
      if (connection) await connection.end();
    },
  };
}
