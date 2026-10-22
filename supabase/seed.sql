-- FriendLoop Seed Data: Curated MVP Question Library
-- All items strictly comply with Mandatory Content Safety Requirements
-- Zero religion, zero politics, zero bullying, zero sensitive/invasive questions.

INSERT INTO public.question_library (
    prompt,
    game_type,
    category,
    tone,
    language,
    locale,
    age_suitability,
    tags,
    review_status,
    reviewed_at,
    reviewer_notes
) VALUES
(
    'Who is most likely to order takeout while food is actively cooking in the oven?',
    'most_likely_to',
    'food',
    'playful',
    'en',
    'en-US',
    'all_ages',
    ARRAY['food', 'everyday', 'cooking'],
    'approved',
    now(),
    'Approved: Lighthearted everyday humor, meets all safety guidelines.'
),
(
    'Who is most likely to accidentally leave the movie theater with someone else''s jacket?',
    'most_likely_to',
    'everyday',
    'lighthearted',
    'en',
    'en-US',
    'all_ages',
    ARRAY['humor', 'everyday', 'accidents'],
    'approved',
    now(),
    'Approved: Harmless situational dilemma.'
),
(
    'Who is most likely to pack three suitcases for a weekend trip?',
    'most_likely_to',
    'travel',
    'playful',
    'en',
    'en-US',
    'all_ages',
    ARRAY['travel', 'vacation', 'packing'],
    'approved',
    now(),
    'Approved: Classic low-stakes travel banter.'
),
(
    'Who is most likely to stay up until 4:00 AM reading random Wikipedia articles?',
    'most_likely_to',
    'hobbies',
    'thoughtful',
    'en',
    'en-US',
    'all_ages',
    ARRAY['trivia', 'nightowl', 'curiosity'],
    'approved',
    now(),
    'Approved: Relatable personal quirk, completely non-invasive.'
),
(
    'Who is most likely to become utterly obsessed with a new video game and forget to text back for two days?',
    'most_likely_to',
    'gaming',
    'playful',
    'en',
    'en-US',
    'all_ages',
    ARRAY['gaming', 'communication', 'tech'],
    'approved',
    now(),
    'Approved: Common social gaming dilemma.'
),
(
    'Who is most likely to cheer for whichever team has the coolest jerseys?',
    'most_likely_to',
    'sports',
    'absurd',
    'en',
    'en-US',
    'all_ages',
    ARRAY['sports', 'fashion', 'casual'],
    'approved',
    now(),
    'Approved: Safe, playful sporting observation.'
),
(
    'Who is most likely to get completely lost in a shopping mall they have visited twenty times?',
    'most_likely_to',
    'everyday',
    'playful',
    'en',
    'en-US',
    'all_ages',
    ARRAY['direction', 'shopping', 'navigation'],
    'approved',
    now(),
    'Approved: Friendly navigation humor.'
),
(
    'Who is most likely to spend an entire hour researching the best pizza place in town before ordering from the place right next door?',
    'most_likely_to',
    'food',
    'playful',
    'en',
    'en-US',
    'all_ages',
    ARRAY['food', 'decisions', 'pizza'],
    'approved',
    now(),
    'Approved: Relatable decision paralysis.'
)
ON CONFLICT DO NOTHING;
