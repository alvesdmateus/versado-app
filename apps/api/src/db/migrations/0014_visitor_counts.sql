CREATE TABLE "visitor_counts" (
	"day" date NOT NULL,
	"name" text NOT NULL,
	"total" integer NOT NULL,
	CONSTRAINT "visitor_counts_day_name_pk" PRIMARY KEY("day","name")
);
