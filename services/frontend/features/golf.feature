Feature: Golf with others

  Rule: GOLF-1 Bots keep a player company until real players need the space

    Scenario Outline: Waiting for somebody to play with
      Given a golfer who has been alone for <time> seconds on hole <hole>
      Then <bots> bots join the round

      Examples:
        | time | hole | bots |
        | 5    | 1    | 0    |
        | 15   | 1    | 3    |
        | 15   | 2    | 0    |

    Scenario Outline: Real players turn up
      Given a golf round with 3 bots
      When <players> real players have a place in it
      Then <bots> bots stay

      Examples:
        | players | bots |
        | 2       | 3    |
        | 5       | 3    |
        | 6       | 2    |
        | 7       | 1    |
        | 8       | 0    |

  Rule: GOLF-2 Bots keep roughly in time with the players

    Scenario Outline: A bot decides when to swing
      Given a bot on hole 3 that has swung twice
      When the only player is on hole <hole> and has swung <strokes> times
      Then the bot <does>

      Examples:
        | hole | strokes | does                    |
        | 3    | 2       | plays                   |
        | 3    | 1       | lets the player go next |
        | 4    | 0       | hurries                 |
        | 2    | 4       | waits for the player    |

    Scenario: Players on different holes
      Given a bot on hole 3 that has swung twice
      When one player is on hole 2 and another is on hole 5
      Then the bot hurries
