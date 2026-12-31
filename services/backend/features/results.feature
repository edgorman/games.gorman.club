Feature: Results

  Rule: RESULTS-2 A player has one result for each game and day, and the first one stands

    Solo games, random rounds and dailies from the archive never count, so the site doesn't send them.

    Scenario: Playing again on another device changes nothing
      Given ann signs in on a phone
      And it is "12:00" UTC on 5 January
      When ann sends 3 guesses for the Letter Rip of 5 January
      And ann signs in on a laptop
      And ann sends 2 guesses for the Letter Rip of 5 January
      Then ann's page shows 3 guesses for Letter Rip on 5 January
      And ann's page shows Letter Rip played 1 time

  Rule: RESULTS-3 A result is accepted only while its day is still today somewhere in the world

    Scenario Outline: The results of 5 January
      Given ann signs in on a phone
      And it is "<time>" UTC on <day> January
      When ann sends 3 guesses for the Letter Rip of 5 January
      Then the answer is "<answer>"

      Examples:
        | time  | day | answer         |
        | 09:59 | 4   | date is closed |
        | 10:00 | 4   | ok             |
        | 11:59 | 6   | ok             |
        | 12:00 | 6   | date is closed |

  Rule: RESULTS-4 An impossible result is refused

    Each daily of the site says what it accepts.

    Scenario Outline: What each game accepts
      Given ann signs in on a phone
      And it is "12:00" UTC on 5 January
      When ann sends the result <result> for "<game>" on 5 January
      Then the answer is "<answer>"

      Examples:
        | game               | result                                                 | answer               |
        | fairway-finder     | {"strokes":[4,3,5,4,4,3,5,4,4],"time":312000}          | ok                   |
        | fairway-finder     | {"strokes":[4,3,5,4,4,3,5,4],"time":312000}            | result isn't possible |
        | fairway-finder     | {"strokes":[4,3,5,4,4,3,5,4,11],"time":312000}         | result isn't possible |
        | fairway-finder     | {"strokes":[4,3,5,4,4,3,5,4,4]}                        | result isn't possible |
        | letter-rip         | {"guesses":6}                                          | ok                   |
        | letter-rip         | {"guesses":0}                                          | ok                   |
        | letter-rip         | {"guesses":7}                                          | result isn't possible |
        | solitaire          | {"points":700,"time":240000}                           | ok                   |
        | solitaire          | {"points":700}                                         | result isn't possible |
        | crossy-mccrossword | {"time":95000,"help":0}                                | ok                   |
        | number-nook        | {"time":0,"help":0}                                    | result isn't possible |
        | tetris             | {"points":12000,"lines":30}                            | ok                   |
        | places             | {"points":6,"of":8,"time":0}                           | ok                   |
        | places             | {"points":9,"of":8,"time":0}                           | result isn't possible |
        | booster-catch      | {"points":1001}                                        | result isn't possible |
        | it-hertz           | {"points":87}                                          | ok                   |
        | word-tiles         | {"points":212}                                         | ok                   |
        | millionaire        | {"points":1000001}                                     | ok                   |
        | jigsaw             | {"points":1}                                           | game has no daily    |
