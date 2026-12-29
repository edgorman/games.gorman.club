Feature: Matching a pitch in It Hertz

  Rule: HERTZ-1 The score is how many Hz the player is off, whichever way

    Scenario Outline: Locking in a pitch
      Given a pitch of 440 Hz to remember
      When the player locks in <guess> Hz
      Then they are <off> Hz off

      Examples:
        | guess | off |
        | 440   | 0   |
        | 447   | 7   |
        | 433   | 7   |

  Rule: HERTZ-2 Everyone gets the same pitch on the same day

    Scenario: Two players on one day
      When two players open the daily pitch of 2027-01-05
      Then they get the same pitch, with the slider in the same place
