import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const read = (path) => fs.readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const skill = read("../skills/triquote-shield/SKILL.md");

test("the hosted skill is the same file as the installable skill", () => {
  assert.equal(read("../docs/skill.md"), skill);
});

test("the skill carries the frontmatter Skills Hub requires", () => {
  const frontmatter = skill.split("---")[1];
  for (const field of ["name: triquote-shield", "description: ", "version: ", "license: MIT"]) {
    assert.ok(frontmatter.includes(field), `missing ${field}`);
  }
});

test("the skill names the deployed Shield contract and every grading reason", () => {
  assert.ok(skill.includes("0x1486a1a3F7e0e27A0735E8e1A6cA6867210f191B"));
  for (const reason of ["REF_PREMIUM", "REF_DISCOUNT", "ORACLE_DEVIATION", "PEER_OUTLIER", "MULTIPLIER_MISMATCH", "MULTIPLIER_PAUSED"]) {
    assert.ok(skill.includes(reason), `missing ${reason}`);
  }
});
