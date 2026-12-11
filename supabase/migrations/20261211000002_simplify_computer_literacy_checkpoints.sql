-- Computer literacy module checkpoints become passable at 70% instead of 80%.
-- Only the inter-module checkpoints and their stored descriptions change; the
-- final course assessment keeps its 80% bar, and no learner progress is touched.

UPDATE public.roadmap_nodes
SET required_score = 70,
    description = REPLACE(description, 'Kamida 80%', 'Kamida 70%'),
    can_do_objective = REPLACE(can_do_objective, 'kamida 80%', 'kamida 70%')
WHERE course_id = 'course_computer_literacy_01'
  AND node_kind = 'unit_checkpoint'
  AND required_score = 80;
