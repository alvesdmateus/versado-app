-- Weekly funnel review. Paste into the Neon SQL Editor (all four queries) and run.
-- Covers the last 28 days and only learners who agreed to share (query 4: visitors without an account). Change the interval to look closer.

-- 1. How many learners reached each step, and how many the step before it lost.
--    Reaching a later step counts as reaching the earlier ones.
with steps (position, step) as (
  values (1, 'sign_up'), (2, 'track_selected'), (3, 'lesson_started'),
         (4, 'prediction_committed'), (5, 'lesson_completed'), (6, 'review_done')
),
furthest as (
  select e.user_id, max(s.position) as position
  from funnel_events e join steps s on s.step = e.name
  where e.occurred_at > now() - interval '28 days'
  group by e.user_id
),
reached as (
  select s.position, s.step, count(f.user_id)::int as learners
  from steps s left join furthest f on f.position >= s.position
  group by s.position, s.step
)
select step, learners,
       (lag(learners) over (order by position) - learners)::int as lost_since_previous,
       round(100.0 * learners / nullif(first_value(learners) over (order by position), 0))::int as percent_of_first
from reached
order by position;

-- 2. Lessons people start but do not finish, and how often their first prediction is wrong.
with first_predictions as (
  select distinct on (user_id, details->>'moduleId')
         details->>'moduleId' as lesson, (details->>'correct')::boolean as correct
  from funnel_events
  where name = 'prediction_committed' and occurred_at > now() - interval '28 days'
  order by user_id, details->>'moduleId', occurred_at
),
lessons as (
  select details->>'moduleId' as lesson,
         count(distinct user_id) filter (where name = 'lesson_started')::int as started,
         count(distinct user_id) filter (where name = 'lesson_completed')::int as completed
  from funnel_events
  where details ? 'moduleId' and occurred_at > now() - interval '28 days'
  group by 1
)
select l.lesson, l.started, l.completed,
       (select round(100.0 * count(*) filter (where not p.correct) / nullif(count(*), 0))::int
        from first_predictions p where p.lesson = l.lesson) as percent_first_prediction_wrong
from lessons l
order by l.started - l.completed desc, percent_first_prediction_wrong desc nulls last, l.lesson;

-- 3. How much of the test the numbers above cover: new accounts, and how many of them share.
select count(*)::int as new_accounts,
       count(*) filter (where exists (select 1 from funnel_events e where e.user_id = u.id))::int as sharing
from users u
where u.created_at > now() - interval '28 days';

-- 4. Visitors without an account in the sample lesson. Visits, not people: a reload counts again.
--    Percentages are of the visits that started. Opening sign-up is not yet an account: see new_accounts above.
with totals as (
  select coalesce(sum(total) filter (where name = 'sample_started'), 0)::int as started,
         coalesce(sum(total) filter (where name = 'sample_finished'), 0)::int as finished,
         coalesce(sum(total) filter (where name = 'sample_signup_opened'), 0)::int as signup_opened
  from visitor_counts
  where day > (now() at time zone 'utc')::date - 28
)
select started, finished, signup_opened,
       round(100.0 * finished / nullif(started, 0))::int as percent_finished,
       round(100.0 * signup_opened / nullif(started, 0))::int as percent_opened_signup
from totals;
