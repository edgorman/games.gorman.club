Feature: Landing in Booster Catch

  Rule: BOOSTER-1 Everyone gets the same daily landing, at the normal difficulty

    Scenario: Two players on the same day
      Given two players who open the daily landing of 29 December
      Then they get the same target, start and wind
      And the difficulty is normal

  Rule: BOOSTER-2 A booster has to come down on its target slowly and nearly upright

    Scenario Outline: Reaching the target
      Given a booster over the middle of the <target>
      When it comes down at <down> m/s, moving sideways at <side> m/s and leaning <lean> degrees
      Then it has <result>

      Examples:
        | target | down | side | lean | result  |
        | pad    | 3    | 0    | 0    | landed  |
        | pad    | 12   | 0    | 0    | crashed |
        | pad    | 3    | 6    | 0    | crashed |
        | pad    | 3    | 0    | 15   | crashed |
        | tower  | 3    | 0    | 0    | landed  |
        | tower  | 12   | 0    | 0    | crashed |

  Rule: BOOSTER-3 A landing scores up to 400 for being gentle, 400 for being central and 200 for spare fuel, and a crash scores nothing

    Scenario Outline: Scoring
      Given a booster <off> metres from the middle of the pad with <fuel>% of its fuel
      When it comes down at <down> m/s, moving sideways at 0 m/s and leaning 0 degrees
      Then it scores <points> points

      Examples:
        | off | fuel | down | points |
        | 0   | 50   | 1    | 1000   |
        | 0   | 20   | 1    | 900    |
        | 0   | 50   | 5    | 850    |
        | 16  | 50   | 1    | 806    |
        | 0   | 50   | 12   | 0      |
