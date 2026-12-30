CREATE TABLE lava_season (
  singleton INTEGER PRIMARY KEY CHECK (singleton=1),
  week INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE lava_weekly (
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
CREATE INDEX lava_weekly_rank ON lava_weekly (stage, peak DESC, ticks, id);
--> statement-breakpoint
CREATE TABLE lava_awards (
  week INTEGER NOT NULL,
  stage TEXT NOT NULL,
  place INTEGER NOT NULL CHECK (place BETWEEN 1 AND 3),
  id TEXT NOT NULL,
  PRIMARY KEY (week, stage, place)
);
--> statement-breakpoint
CREATE INDEX lava_award_owner ON lava_awards (id, stage, place, week);
