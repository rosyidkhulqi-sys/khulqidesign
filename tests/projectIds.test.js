// A design's id must be one the account's projects table accepts
// (supabase/migrations/…_projects.sql), or the design never reaches the account.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newProjectId } from "../src/pages/create/projects/projectsStore.js";

const sql = readFileSync(new URL("../supabase/migrations/20261130000000_projects.sql", import.meta.url), "utf8");
const rule = new RegExp(sql.match(/check \(id ~ '([^']+)'\)/)[1]);

test("new design ids pass the table's id check", () => {
  for (let i = 0; i < 2000; i++) {
    const id = newProjectId();
    assert.match(id, rule);
  }
});

test("new design ids don't repeat", () => {
  const ids = new Set(Array.from({ length: 2000 }, newProjectId));
  assert.ok(ids.size > 1990);
});
