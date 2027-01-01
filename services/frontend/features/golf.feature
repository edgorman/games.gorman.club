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

  Rule: GOLF-3 A course has weather typical of England at that time of year
    It never follows the real forecast, and it doesn't change the wind or how the ball flies.

    Scenario: Everyone gets the same weather
      Given the weather on course 40 in January
      Then it is the same each time it is looked up

    Scenario Outline: Rain through the year
      Given the weather on 5000 courses in <month>
      Then about <wet> in 100 have rain or snow

      Examples:
        | month    | wet |
        | January  | 42  |
        | May      | 31  |
        | November | 46  |

    Scenario Outline: Cold weather keeps to the cold months
      Given the weather on 5000 courses in <month>
      Then <some or no> courses have <weather>

      Examples:
        | month   | some or no | weather |
        | January | some       | frost   |
        | January | some       | snow    |
        | July    | no         | frost   |
        | July    | no         | snow    |

  Rule: GOLF-4 Bots play better at times, and when a player is on a hot streak
    A hot streak is birdie or better on two of the last three holes.

    Scenario Outline: A player's last holes, all par 4
      Given a golfer whose holes took <strokes> strokes
      Then the streak is <streak>

      Examples:
        | strokes    | streak |
        | 3, 3       | hot    |
        | 4, 3, 5, 2 | hot    |
        | 3, 4, 4    | cold   |
        | 3, 3, 4, 4 | cold   |

    Scenario Outline: How well a bot plays a hole
      Given a bot that draws <draw> for the hole and a <streak> player
      Then it plays <how>

      Examples:
        | draw | streak | how        |
        | 0.1  | cold   | ordinarily |
        | 0.5  | cold   | well       |
        | 0.9  | cold   | sharply    |
        | 0.1  | hot    | sharply    |
