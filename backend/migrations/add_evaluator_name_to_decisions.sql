-- Run on the application's existing database before opening Abstract Decisions.
SET @add_evaluator_name = IF(
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'abstract_evaluator_decisions'
      AND column_name = 'evaluator_name'
  ),
  'SELECT ''Evaluator name column already exists'' AS message',
  'ALTER TABLE abstract_evaluator_decisions ADD COLUMN evaluator_name VARCHAR(100) NULL'
);
PREPARE evaluator_name_migration FROM @add_evaluator_name;
EXECUTE evaluator_name_migration;
DEALLOCATE PREPARE evaluator_name_migration;

-- Preserve existing name snapshots and recover names for older decisions.
UPDATE abstract_evaluator_decisions AS decision
JOIN users AS evaluator ON evaluator.id = decision.evaluator_id
SET decision.evaluator_name = evaluator.full_name
WHERE decision.evaluator_name IS NULL;
