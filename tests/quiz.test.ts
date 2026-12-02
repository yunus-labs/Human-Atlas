import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import type { Catalog } from "../src/types";
import { locationClue, quizOptions } from "../src/quiz";

for (const name of ["catalog", "female-atlas"]) {
  test(name + " has distinct quiz answers for every topic and difficulty", () => {
    const catalog: Catalog = JSON.parse(readFileSync("public/models/" + name + ".json", "utf8"));
    const lessons = catalog.structures.filter(s => s.metadataVerified);
    for (const topic of new Set(["", ...lessons.map(s => s.region || s.system)])) {
      const pool = lessons.filter(s => !topic || (s.region || s.system) === topic);
      for (const target of pool) for (const count of [2, 4, 6]) {
        const options = quizOptions(target, pool, lessons, count);
        assert.equal(options.length, count);
        assert.equal(new Set(options.map(s => s.name.toLowerCase())).size, count);
        assert.deepEqual(options.filter(s => locationClue(s) === locationClue(target)), [target]);
        if (["left", "right"].includes(target.laterality)) {
          assert.ok(locationClue(target).toLowerCase().includes(target.laterality));
        }
      }
    }
  });
}
