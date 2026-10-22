<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Mandatory Content Safety and Respect Requirements

FriendLoop must be a fun, inclusive social game that respects personal boundaries. These requirements apply to all curated questions, game prompts, translations, recommendations, future user-generated content, and shareable recaps.

### Prohibited content
- No religious topics, religious beliefs, religious identity, or religious comparisons.
- No political topics, political affiliation, political persuasion, or political comparisons.
- No insults, humiliation, bullying, harassment, hate speech, or discriminatory stereotypes.
- No attacks or ranking of players based on appearance, body, intelligence, income, social status, disability, or other personal characteristics.
- No prompts pressuring players to disclose secrets, intimate details, health information, trauma, family problems, relationship difficulties, or other sensitive personal information.
- No content that targets a player or protected group for ridicule.

### Permitted content
- Lighthearted everyday situations, hobbies, activities, entertainment, travel, food, sports, gaming, and other low-stakes interests.
- Positive, playful competition and achievements.
- Humour that does not depend on humiliating, stereotyping, or exposing someone.

### Content governance
1. Use a curated, reviewed question library for the MVP. Do not allow unrestricted custom prompts in the initial release.
2. Store review status and relevant category, tone, locale, language, and age-suitability metadata with each question.
3. Treat translations and locale adaptations as content that also requires review.
4. Provide a way to report inappropriate content and a mechanism to disable or remove reported questions.
5. Do not assume that a question is safe merely because it contains no prohibited keywords; assess its meaning, context, and likely impact.
6. Keep these requirements in the product roadmap and as explicit acceptance criteria for future content-related milestones.

**Acceptance criterion:** No question may be published to the game library without passing the content review requirements above. If suitability is uncertain, exclude the question until it has been reviewed.
