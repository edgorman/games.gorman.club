Feature: Slightly Richer-aire

  Rule: RICHER-1 The daily takes turns through the built-in questions

    It is the same for everyone, so a player's own questions never come up in it.

    Scenario: Playing the daily every day for a year
      Given the built-in questions
      When someone plays the daily every day for 365 days
      Then no question comes back within 25 days
      And no two questions in a row have the same category

  Rule: RICHER-2 A player's own questions come up before the built-in ones

    Scenario Outline: Playing solo with a question of your own for the first step
      Given a question of your own for step 1
      When someone plays step 1 for the <time> time
      Then the question is <question>

      Examples:
        | time   | question |
        | first  | your own |
        | second | built in |

  Rule: RICHER-3 In a hosted show, Ask the Audience counts the votes from the audience's phones

    The TV and the phones show how many have voted, but not for what, until the vote closes.

    Scenario: The audience votes
      Given a hosted show where the contestant has asked the audience
      When 3 phones vote for A and 1 votes for B
      And the vote closes
      Then the TV shows 75% for A and 25% for B

    Scenario: The vote is still open
      Given a hosted show where the contestant has asked the audience
      When 3 phones vote for A and 1 votes for B
      Then the TV shows 4 votes, but not for what

    Scenario: A phone votes twice
      Given a hosted show where the contestant has asked the audience
      When a phone votes for A and then for B
      And the vote closes
      Then the TV shows 100% for A and 0% for B
