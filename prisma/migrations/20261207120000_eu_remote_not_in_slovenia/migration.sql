-- Location rule change: "EU" alone no longer counts as Slovenia; the ad must
-- name Slovenia ("SI"). Only the flag changes; no job is deleted.
UPDATE "Job" SET "inSlovenia" = false
WHERE "inSlovenia" AND NOT EXISTS (SELECT 1 FROM unnest("countries") c WHERE upper(trim(c)) = 'SI');
