import "dotenv/config";

const baseUrl = process.env.TURSO_DATABASE_URL.replace("libsql://", "https://");
const token = process.env.TURSO_AUTH_TOKEN;

const statements = [
  `CREATE TABLE IF NOT EXISTS "CommandSchema" ("id" TEXT NOT NULL PRIMARY KEY, "commandId" INTEGER NOT NULL, "label" TEXT NOT NULL, "fields" JSONB NOT NULL, "bitFields" JSONB, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" DATETIME NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "CommandSchema_commandId_key" ON "CommandSchema"("commandId")`,
  `CREATE TABLE IF NOT EXISTS "ActionCommand" ("id" TEXT NOT NULL PRIMARY KEY, "commandId" INTEGER NOT NULL, "label" TEXT NOT NULL, "description" TEXT NOT NULL DEFAULT '', "arguments" JSONB NOT NULL, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" DATETIME NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ActionCommand_commandId_key" ON "ActionCommand"("commandId")`,
  `CREATE TABLE IF NOT EXISTS "ComputedVariable" ("id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "inputs" JSONB NOT NULL, "expression" TEXT NOT NULL, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" DATETIME NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ComputedVariable_name_key" ON "ComputedVariable"("name")`,
  `CREATE TABLE IF NOT EXISTS "TelemetrySession" ("id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "description" TEXT NOT NULL DEFAULT '', "schemas" JSONB NOT NULL, "data" JSONB NOT NULL, "savedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
];

const requests = statements.map((sql) => ({ type: "execute", stmt: { sql } }));
requests.push({ type: "close" });

const res = await fetch(`${baseUrl}/v2/pipeline`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ requests }),
});

const data = await res.json();
if (!res.ok) {
  console.error("Failed:", JSON.stringify(data, null, 2));
  process.exit(1);
}
console.log("Tables created successfully on Turso.");
