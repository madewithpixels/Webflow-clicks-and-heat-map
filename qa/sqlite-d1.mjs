// Apply the real migration and Worker SQL. This adapter mirrors the D1 methods
// used here so tests can run without a Cloudflare account or a listening socket.
export function sqliteD1(db) {
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind(...args) {
          const bindings = /\?\d/.test(sql)
            ? [Object.fromEntries(args.map((value, index) => [index + 1, value]))]
            : args;
          return {
            all: async () => ({ results: statement.all(...bindings) }),
            first: async () => statement.get(...bindings) ?? null,
            run: () => statement.run(...bindings)
          };
        }
      };
    },
    async batch(statements) {
      db.exec('BEGIN');
      try {
        for (const statement of statements) statement.run();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
}
