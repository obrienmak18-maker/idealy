-- Keep the free-generation guard aligned with the free plan's 200-point
-- monthly allocation. The functions have appeared with both 100- and 500-
-- generation caps in deployed databases, so normalize either definition.
DO $$
DECLARE
  function_signature REGPROCEDURE;
  function_definition TEXT;
  updated_definition TEXT;
  function_signatures REGPROCEDURE[] := ARRAY[
    'public.get_idealy_free_generation_status(uuid, integer)'::REGPROCEDURE,
    'public.reserve_idealy_free_generation(uuid, text, text, integer)'::REGPROCEDURE
  ];
BEGIN
  FOREACH function_signature IN ARRAY function_signatures LOOP
    function_definition := pg_get_functiondef(function_signature);
    updated_definition := REPLACE(
      REPLACE(
        function_definition,
        'LEAST(GREATEST(COALESCE(p_limit, 5), 1), 500)',
        'LEAST(GREATEST(COALESCE(p_limit, 5), 1), 200)'
      ),
      'LEAST(GREATEST(COALESCE(p_limit, 5), 1), 100)',
      'LEAST(GREATEST(COALESCE(p_limit, 5), 1), 200)'
    );

    IF updated_definition = function_definition
       AND POSITION(
         'LEAST(GREATEST(COALESCE(p_limit, 5), 1), 200)' IN function_definition
       ) = 0 THEN
      RAISE EXCEPTION 'Unexpected quota function definition: %', function_signature;
    END IF;

    IF updated_definition <> function_definition THEN
      EXECUTE updated_definition;
    END IF;
  END LOOP;
END;
$$;
