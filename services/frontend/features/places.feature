Feature: Naming places in State the Obvious

  Rule: PLACES-1 A name counts however it is written, and small slips count once Enter is pressed

    A slip that could be two places, or that is nearer to a place outside the group, doesn't count.

    Scenario Outline: Pressing Enter
      Given a round of <round>
      When the player types "<text>" and presses Enter
      Then <place> counts

      Examples:
        | round       | text                 | place                  |
        | us-states   | new york             | New York               |
        | europe      | BOSNIA & HERZEGOVINA | Bosnia and Herzegovina |
        | europe      | Holland              | Netherlands            |
        | us-states   | Massachusets         | Massachusetts          |
        | us-states   | Sorth Dakota         | nothing                |
        | europe      | Turkey               | nothing                |
        | borders/SEN | Zambia               | nothing                |

  Rule: PLACES-2 A complete name counts without Enter, unless it begins another name that is still to find

    Scenario Outline: Typing
      Given a round of <round>
      When the player types "<text>"
      Then <place> counts

      Examples:
        | round       | text    | place   |
        | us-states   | Texas   | Texas   |
        | us-states   | Tex     | nothing |
        | borders/BEN | Niger   | nothing |
        | borders/BEN | Nigeria | Nigeria |

    Scenario: The other name has been found
      Given a round of borders/BEN
      And the player has named NGA
      When the player types "Niger"
      Then Niger counts

  Rule: PLACES-3 The daily is the same for everyone, and changes every day

    Whole groups take turns, with one country and its neighbours on the days between.

    Scenario: A fortnight of dailies
      Given the dailies of 14 days from 2026-12-28
      Then no day has the same round as the day before
      And every whole group comes up
      And 7 of them are about one country
