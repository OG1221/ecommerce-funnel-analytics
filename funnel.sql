-- GoogleSQL. Run in US against the public Google Merchandise Store GA4 sample.
WITH source_events AS (
  SELECT
    NULLIF(user_pseudo_id, '') AS user_id,
    (SELECT MAX(p.value.int_value) FROM UNNEST(event_params) AS p
     WHERE p.key = 'ga_session_id') AS session_id,
    event_date,
    event_timestamp,
    event_name,
    COALESCE(NULLIF(TRIM(device.category), ''), '(unknown)') AS device,
    CASE
      WHEN NULLIF(TRIM(traffic_source.source), '') IS NOT NULL
        THEN CONCAT(TRIM(traffic_source.source), ' / ',
                    COALESCE(NULLIF(TRIM(traffic_source.medium), ''), '(unknown)'))
    END AS first_touch_source
  FROM `bigquery-public-data.ga4_obfuscated_sample_ecommerce.events_*`
  WHERE _TABLE_SUFFIX BETWEEN '20201101' AND '20210131'
), sessions AS (
  SELECT
    ARRAY_AGG(STRUCT(event_date, device) ORDER BY event_timestamp, event_date, device LIMIT 1)
      [OFFSET(0)] AS first_event,
    COALESCE(ARRAY_AGG(first_touch_source IGNORE NULLS
              ORDER BY event_timestamp, first_touch_source LIMIT 1)[SAFE_OFFSET(0)],
             '(unknown)') AS first_touch_source,
    MIN(IF(event_name = 'view_item', event_timestamp, NULL)) AS view_at,
    ARRAY_AGG(IF(event_name = 'add_to_cart', event_timestamp, NULL) IGNORE NULLS) AS cart_times,
    ARRAY_AGG(IF(event_name = 'begin_checkout', event_timestamp, NULL) IGNORE NULLS) AS checkout_times,
    ARRAY_AGG(IF(event_name = 'purchase', event_timestamp, NULL) IGNORE NULLS) AS purchase_times,
    LOGICAL_OR(event_name = 'purchase') AS any_purchase
  FROM source_events
  WHERE user_id IS NOT NULL AND session_id > 0 AND event_timestamp IS NOT NULL
  GROUP BY user_id, session_id
), carts AS (
  SELECT *, (SELECT MIN(ts) FROM UNNEST(cart_times) AS ts WHERE ts > view_at) AS cart_at
  FROM sessions
), checkouts AS (
  SELECT *, (SELECT MIN(ts) FROM UNNEST(checkout_times) AS ts WHERE ts > cart_at) AS checkout_at
  FROM carts
), purchases AS (
  SELECT *, (SELECT MIN(ts) FROM UNNEST(purchase_times) AS ts WHERE ts > checkout_at) AS purchase_at
  FROM checkouts
)
SELECT
  PARSE_DATE('%Y%m%d', first_event.event_date) AS session_date,
  first_event.device AS device,
  first_touch_source,
  COUNT(*) AS sessions,
  COUNTIF(view_at IS NOT NULL) AS viewed,
  COUNTIF(cart_at IS NOT NULL) AS carted,
  COUNTIF(checkout_at IS NOT NULL) AS checked_out,
  COUNTIF(purchase_at IS NOT NULL) AS purchased,
  COUNTIF(any_purchase) AS any_purchase
FROM purchases
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3;
