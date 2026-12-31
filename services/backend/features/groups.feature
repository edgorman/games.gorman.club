Feature: Friends' groups

  Rule: GROUPS-1 Only its members can see a group

    A group has a name and a code of eight letters, and anyone signed in who has the code can join.

    Scenario: Joining with the code
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      When ben looks at the "letter-rip" board of "Sundays" for 5 January
      Then the answer is "no such group"
      And ben has no groups
      When ben joins "Sundays" on 5 January
      Then the answer is "ok"
      And ben sees that "Sundays" holds ann and ben

    Scenario: Too many wrong codes
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      When ben types 10 wrong codes on 5 January
      And ben joins "Sundays" on 5 January
      Then the answer is "too many wrong codes, try again later"
      Given it is "13:00" UTC on 5 January
      When ben joins "Sundays" on 5 January
      Then the answer is "ok"

  Rule: GROUPS-2 One group covers every game with a leaderboard

    Members see one another's results as they arrive, whether or not they have played.

    Scenario: Joining once shows every game's board
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And ben joins "Sundays" on 5 January
      When ann sends 3 guesses for the Letter Rip of 5 January
      And ann sends the result {"points":87} for "it-hertz" on 5 January
      Then ben's "letter-rip" board of "Sundays" for 5 January reads:
        | place | player | result    |
        | 1     | ann    | 3 guesses |
      And ben's "it-hertz" board of "Sundays" for 5 January reads:
        | place | player | result    |
        | 1     | ann    | 87 points |

  Rule: GROUPS-3 A group shows a member's results from the day they joined until they leave

    Scenario: Only from the day of joining, and gone after leaving
      Given it is "11:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And ben sends 3 guesses for the Letter Rip of 4 January
      And ben sends 4 guesses for the Letter Rip of 5 January
      When ben joins "Sundays" on 5 January
      Then ann's "letter-rip" board of "Sundays" for 4 January reads:
        | place | player | result |
      And ann's "letter-rip" board of "Sundays" for 5 January reads:
        | place | player | result    |
        | 1     | ben    | 4 guesses |
      When ben leaves "Sundays"
      Then ann's "letter-rip" board of "Sundays" for 5 January reads:
        | place | player | result |
      And ben's page shows Letter Rip played 2 times

  Rule: GROUPS-4 The owner can remove someone, which blocks them from the group

    Scenario: Removed, blocked, then unblocked
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And ben joins "Sundays" on 5 January
      And cat joins "Sundays" on 5 January
      When cat removes ben from "Sundays"
      Then the answer is "only the owner can remove someone"
      When ann removes ben from "Sundays"
      And ben joins "Sundays" on 5 January
      Then the answer is "the owner removed you from this group"
      When ann unblocks ben from "Sundays"
      And ben joins "Sundays" on 5 January
      Then the answer is "ok"

    Scenario: The group closes when its owner leaves
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And ben joins "Sundays" on 5 January
      And ben sends 3 guesses for the Letter Rip of 5 January
      When ann leaves "Sundays"
      Then ben has no groups
      And ben's page shows Letter Rip played 1 time
      When cat joins "Sundays" on 5 January
      Then the answer is "no such group"

    Scenario: The group closes when its owner deletes the account
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And ben joins "Sundays" on 5 January
      And ann sends 3 guesses for the Letter Rip of 5 January
      And ben sends 2 guesses for the Letter Rip of 5 January
      When ann deletes the account
      Then ben has no groups
      And nothing of ann's is stored

  Rule: GROUPS-5 Groups are limited, so that the cost stays small

    Scenario: 20 members in a group
      Given it is "12:00" UTC on 5 January
      And ann starts the group "Sundays" on 5 January
      And 19 more players join "Sundays" on 5 January
      When ben joins "Sundays" on 5 January
      Then the answer is "the group is full"

    Scenario: 5 new groups a day and 10 groups a player
      Given it is "12:00" UTC on 5 January
      And ben starts the group "Sundays" on 5 January
      And ann starts 5 groups on 5 January
      When ann starts the group "Sixth" on 5 January
      Then the answer is "you can start 5 groups a day"
      Given it is "12:00" UTC on 6 January
      And ann starts 5 groups on 6 January
      When ann joins "Sundays" on 6 January
      Then the answer is "you can be in 10 groups at most"
