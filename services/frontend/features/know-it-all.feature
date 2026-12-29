Feature: Know It All

  Rule: KNOW-1 With friends, one clock counts the round for everyone

    General knowledge has the same questions for all of them, so nobody gains by coming late.

    Scenario Outline: Coming late to a round of 150 seconds
      Given a round with friends that started <ago> seconds ago
      When a friend comes back to it
      Then they have <left> seconds to answer

      Examples:
        | ago | left |
        | 0   | 150  |
        | 40  | 110  |
        | 200 | 0    |
