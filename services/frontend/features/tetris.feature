Feature: Racing friends in Block and Roll

  Rule: BLOCKS-1 Everyone in a race gets the same pieces in the same order

    Scenario: Two players who play differently
      Given two players in the same race
      When one drops every piece and the other holds some
      Then both were given the same pieces

  Rule: BLOCKS-2 Clearing two or more rows at once sends junk rows to a rival

    Scenario Outline: Clearing rows
      Given a player in a race with no junk on its way
      When they clear <rows> rows at once
      Then <junk> junk rows go to a rival

      Examples:
        | rows | junk |
        | 1    | 0    |
        | 2    | 1    |
        | 3    | 2    |
        | 4    | 4    |

  Rule: BLOCKS-3 A clear first cancels junk on its way to the player who made it

    Scenario Outline: Clearing four rows with junk on its way
      Given a player in a race with <coming> junk rows on their way
      When they clear 4 rows at once
      Then <junk> junk rows go to a rival
      And <left> junk rows are still on their way

      Examples:
        | coming | junk | left |
        | 1      | 3    | 0    |
        | 4      | 0    | 0    |
        | 6      | 0    | 2    |
