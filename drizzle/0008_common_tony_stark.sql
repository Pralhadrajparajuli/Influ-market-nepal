ALTER TABLE "unlocked_creator_profiles" ADD COLUMN "creator_username" text;
--> statement-breakpoint
ALTER TABLE "unlocked_creator_profiles" ADD COLUMN "creator_name" text;
--> statement-breakpoint
UPDATE "unlocked_creator_profiles" AS unlocked
SET "creator_username" = creator."username",
    "creator_name" = creator."display_name"
FROM "creator_profiles" AS creator
WHERE creator."id" = unlocked."creator_profile_id";
--> statement-breakpoint
UPDATE "unlocked_creator_profiles"
SET "creator_username" = COALESCE("creator_username", 'deleted-creator'),
    "creator_name" = COALESCE("creator_name", 'Deleted creator');
--> statement-breakpoint
ALTER TABLE "unlocked_creator_profiles" DROP CONSTRAINT "unlocked_creator_profiles_creator_profile_id_creator_profiles_id_fk";
--> statement-breakpoint
ALTER TABLE "unlocked_creator_profiles" ALTER COLUMN "creator_username" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "unlocked_creator_profiles" ALTER COLUMN "creator_name" SET NOT NULL;