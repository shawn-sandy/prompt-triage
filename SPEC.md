# Spec: token usage in the /triage-stats report

## Goal

The `/triage-stats` report shows cost, prompts and context share for each rating, but nothing about tokens. This change
adds the context tokens a session held at the end of its latest turn. The figure appears as an average next to a session
count, the same way the cost column appears. Sessions with no token reading, or a reading the report cannot use, are
counted and named in notes instead of being dropped without a word.

## Definition of the figure

`tokens` is `$.session.usage().context.tokens`, read at the end of the latest main-loop turn after the decision. It is the
amount of context the session holds at that point, a fill level and not a running total. It goes up as the context grows
and goes down after a `/compact`. It is recorded the same way `ctx` is recorded today.

## Scope

In scope:

1. Record `tokens` on the decision entry in the existing `turn.complete` hook, next to `ctx`. Rules for writing it:
   - Write it only when it is present and has changed.
   - Leave it out when the usage read fails.
2. Add a `tokens?: number` field to the `Decision` and `Spend` types in `hooks/lib/models.ts`.
3. Add a token table to `tally()` in `hooks/lib/stats.ts`, grouped by Rating x Choice like the cost table.
4. Add an "Average tokens per prompt" column to that table (an extra chosen in the interview).
5. Add "Average tokens" and a matching "Sessions" column to the by-effort cost table (an extra chosen in the interview).
6. Add the empty and error states below.
7. Add tests in `hooks/register.test.ts` that compare the report with an exact expected snapshot.

Out of scope: a cumulative token counter, input/output splits, a row for each session, any change to the status row, and any
change to how old entries are stored.

## Number format

Token averages use the compact format the status row already uses: `Intl.NumberFormat('en', { notation: 'compact',
maximumFractionDigits: 1 })`, so 48213 becomes `48.2K` and 950 stays `950`. The status row and the report share a single
`COMPACT_NUMBER` constant, moved from `hooks/register.ts` to `hooks/lib/stats.ts` and imported by `register.ts`.

## Validity of a stored reading

An entry's `tokens` falls into one of three classes:

- **Valid**: a finite number of zero or more.
- **Missing**: the field is absent. Every entry logged before this change is missing.
- **Unreadable**: the field is present but not valid, for example a negative number, `null` or a string.

Only valid readings go into an average.

## Output format

### Token table

The token table is a new section. It goes after the "by the effort" table and before the prompts/context table. It is
built only from entries with a valid reading:

```
Average context tokens at the end of a session's latest turn:

| Rating | Choice | Sessions | Average tokens | Average tokens per prompt | Sessions |
| --- | --- | --- | --- | --- | --- |
| complex | switched | 2 | 45K | 15K | 2 |
```

- Ratings come in `SUGGEST` order and choices in `KINDS` order. A row appears only when at least one valid entry falls in
  it, the same rule the cost table uses.
- The first `Sessions` is the number of valid entries in the row. `Average tokens` is their mean.
- `Average tokens per prompt` is the mean of `tokens / prompts` over the row's valid entries whose `prompts` is a number
  above zero. The second `Sessions` counts those entries. When the row has none, the cell is `-` and the count is `0`.

### Notes under the token table

Each note is its own paragraph after the table, and appears only when its count is above zero:

- `N session(s) had no token reading and (is|are) left out.` (missing)
- `N session(s) had an unreadable token reading and (is|are) left out.` (unreadable)

The noun and verb follow the count: `1 session had ... and is left out`, `2 sessions had ... and are left out`.

### Empty state

When no entry in the tally has a valid reading, the table and the missing note are both replaced by:

```
No session has a token reading yet. Sessions rated from this version on record their tokens at the end of each turn.
```

The unreadable note still follows it when its count is above zero. The line leaves out the words "context" and "prompt",
because an existing test checks that a report with only counts mentions neither.

### By-effort table

```
| Rating | Effort | Sessions | Average cost | Average tokens | Sessions |
```

The rows are the same as today: entries with both an effort and a cost. `Average tokens` is the mean over the row's entries
with a valid reading, and the second `Sessions` counts them. When there are none, the cell is `-` and the count is `0`.

### Unchanged

- With no decisions at all, the report still prints only its existing "No decisions logged ..." line.
- The closing line "Sessions differ in task, so this shows association, not cause." still appears exactly when at least
  one averaged table appears. The token empty-state line is not a table, so it does not count toward that.
- Whenever the list has entries, the token section is present, either as the table or as the empty-state line.

## Verification

`claude plugin test .` runs `hooks/register.test.ts`. New tests pass sample entries to `tally()` and compare the whole
output with an exact expected string. The samples cover:

1. A mix of valid, missing and unreadable readings: table, per-prompt column, both notes, and the effort columns.
2. No valid readings, with some unreadable ones: the empty-state line plus the unreadable note.
3. No token field anywhere (the old log): the empty-state line only, and the other tables unchanged.

A test that `turn.complete` writes `tokens` to the entry is also included.
