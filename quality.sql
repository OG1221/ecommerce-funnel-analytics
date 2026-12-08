-- GoogleSQL. Inspect coverage and missing keys before interpreting the funnel.
WITH source_events AS (
  SELECT
    event_name,
    event_timestamp,
    NULLIF(user_pseudo_id, '') AS user_id,
    (SELECT MAX(p.value.int_value) FROM UNNEST(event_params) AS p
     WHERE p.key = 'ga_session_id') AS session_id,
    NULLIF(TRIM(device.category), '') AS device,
    NULLIF(TRIM(traffic_source.source), '') AS first_touch_source
  FROM `bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`
  WHERE _TABLE_SUFFIX BETWEEN '20201101' AND '20210131'
), flagged_events AS (
  SELECT *, user_id IS NOT NULL AND COALESCE(session_id, 0) > 0
    AND event_timestamp IS NOT NULL AS session_eligible
  FROM source_events
)
SELECT
  event_name,
  COUNT(*) AS events,
  COUNTIF(NOT session_eligible) AS excluded_from_funnel,
  SAFE_DIVIDE(COUNTIF(NOT session_eligible), COUNT(*)) AS excluded_share,
  COUNTIF(session_eligible AND device IS NULL) AS eligible_events_without_device,
  COUNTIF(session_eligible AND first_touch_source IS NULL) AS eligible_events_without_source
FROM flagged_events
GROUP BY event_name
ORDER BY events DESC;
