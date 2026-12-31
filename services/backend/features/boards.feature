Feature: Boards

  Rule: BOARD-1 Each game ranks a day in its own way

    Players who are equal share a place.

    Scenario: Fairway Finder by strokes, then time
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And ben joins "Sundays" on 5 January
      And cat joins "Sundays" on 5 January
      And dan joins "Sundays" on 5 January
      When ann sends the result {"strokes":[4,4,4,4,4,4,4,4,4],"time":312000} for "fairway-finder" on 5 January
      And ben sends the result {"strokes":[4,4,4,4,4,4,4,4,4],"time":312000} for "fairway-finder" on 5 January
      And cat sends the result {"strokes":[4,4,4,4,4,4,4,4,4],"time":400000} for "fairway-finder" on 5 January
      And dan sends the result {"strokes":[4,4,4,4,4,4,4,4,3],"time":900000} for "fairway-finder" on 5 January
      Then ann's "fairway-finder" board of "Sundays" for 5 January reads:
        | place | player | result            |
        | 1     | dan    | 35 strokes 900000 |
        | 2     | ann    | 36 strokes 312000 |
        | 2     | ben    | 36 strokes 312000 |
        | 4     | cat    | 36 strokes 400000 |

    Scenario: Letter Rip by guesses, then everyone who didn't find it
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And ben joins "Sundays" on 5 January
      When ann sends 0 guesses for the Letter Rip of 5 January
      And ben sends 6 guesses for the Letter Rip of 5 January
      Then ann's "letter-rip" board of "Sundays" for 5 January reads:
        | place | player | result    |
        | 1     | ben    | 6 guesses |
        | 2     | ann    | not found |

  Rule: BOARD-2 Someone who starts a daily and doesn't finish shows as "not finished"

    Scenario: Playing until the day closes, then not finished
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And ben joins "Sundays" on 5 January
      And cat joins "Sundays" on 5 January
      When ben begins the "letter-rip" daily of 5 January
      And ann sends 0 guesses for the Letter Rip of 5 January
      Then ann's "letter-rip" board of "Sundays" for 5 January reads:
        | place | player | result    |
        | 1     | ann    | not found |
        |       | ben    | playing   |
      Given it is "12:00" UTC on 6 January
      Then ann's "letter-rip" board of "Sundays" for 5 January reads:
        | place | player | result       |
        | 1     | ann    | not found    |
        |       | ben    | not finished |

    Scenario: Begun before joining
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And ben begins the "letter-rip" daily of 5 January
      When ben joins "Sundays" on 5 January
      Then ann's "letter-rip" board of "Sundays" for 5 January reads:
        | place | player | result  |
        |       | ben    | playing |

  Rule: BOARD-3 A 7 or 30 day board ranks by days won, then by days finished

    Players who share first each win that day, and a Letter Rip nobody solved has no winner.

    Scenario: A week
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And ben joins "Sundays" on 5 January
      And cat joins "Sundays" on 5 January
      And ann sends 2 guesses for the Letter Rip of 5 January
      And ben sends 2 guesses for the Letter Rip of 5 January
      And cat sends 4 guesses for the Letter Rip of 5 January
      And it is "12:00" UTC on 6 January
      And ben sends 3 guesses for the Letter Rip of 6 January
      And cat sends 4 guesses for the Letter Rip of 6 January
      And it is "12:00" UTC on 7 January
      And ann sends 0 guesses for the Letter Rip of 7 January
      Then ann's 7 day "letter-rip" board of "Sundays" to 7 January reads:
        | place | player | result           |
        | 1     | ben    | 2 won 2 finished |
        | 2     | ann    | 1 won 2 finished |
        | 3     | cat    | 0 won 2 finished |
      And ann's 30 day "letter-rip" board of "Sundays" to 7 January reads:
        | place | player | result           |
        | 1     | ben    | 2 won 2 finished |
        | 2     | ann    | 1 won 2 finished |
        | 3     | cat    | 0 won 2 finished |
