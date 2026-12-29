CREATE TABLE lava_scores (
  stage TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  peak INTEGER NOT NULL,
  ticks INTEGER NOT NULL,
  code TEXT NOT NULL,
  proof TEXT NOT NULL,
  PRIMARY KEY (stage, id),
  UNIQUE (stage, proof)
);
--> statement-breakpoint
CREATE INDEX lava_rank ON lava_scores (stage, peak DESC, ticks, id);
