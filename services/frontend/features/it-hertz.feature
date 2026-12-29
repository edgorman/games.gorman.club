Feature: Matching a pitch in It Hertz

  Rule: HERTZ-1 A pitch rates 100 when it is matched, and 12.5 less each time one more than the Hz off doubles

    Too high and too low rate the same.

    Scenario Outline: Locking in a pitch
      Given a pitch of 440 Hz to remember
      When the player locks in <guess> Hz
      Then they are <off> Hz off
      And the pitch rates <rating>

      Examples:
        | guess | off | rating |
        | 440   | 0   | 100    |
        | 441   | 1   | 87.5   |
        | 443   | 3   | 75     |
        | 433   | 7   | 62.5   |
        | 455   | 15  | 50     |
        | 695   | 255 | 0      |
        | 880   | 440 | 0      |

    Scenario: The score for a round
      When a round has pitches that were 0, 1, 3, 7 and 15 Hz off
      Then the round scores 75

  Rule: HERTZ-2 Everyone gets the same five pitches on the same day

    Scenario: Two players on one day
      When two players open the daily pitches of 2027-01-05
      Then they get the same 5 pitches, with the slider in the same places
