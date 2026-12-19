ALTER TABLE projects ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE features ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

-- 移行直後の見た目を変えないよう、移行前の返却順（archived, updated_at DESC, public_id）から振る。
WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY archived, updated_at DESC, public_id) - 1 AS position
  FROM projects
)
UPDATE projects
SET sort_order = (SELECT position FROM numbered WHERE numbered.id = projects.id);

WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (
    PARTITION BY project_id ORDER BY archived, updated_at DESC, public_id
  ) - 1 AS position
  FROM features
)
UPDATE features
SET sort_order = (SELECT position FROM numbered WHERE numbered.id = features.id);
