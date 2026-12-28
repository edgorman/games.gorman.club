Feature: Solitaire statistics

  Rule: SOLITAIRE-1 The daily streak counts days in a row won on their own day

    Today doesn't break a streak until it is over, because it can still be won.

    Scenario Outline: Keeping a streak
      Given a player who won the daily deals of <won> December
      When they look at their statistics on <today> December
      Then their daily streak is <streak>

      Examples:
        | won        | today | streak |
        | 10, 11, 12 | 12    | 3      |
        | 10, 11, 12 | 13    | 3      |
        | 10, 11, 12 | 14    | 0      |
        | 10, 12     | 12    | 1      |

    Scenario: Leaving a daily deal unfinished
      Given a player who won the daily deals of 10, 11 December
      And they started the daily deal of 12 December without winning it
      When they look at their statistics on 13 December
      Then their daily streak is 0

    Scenario: Winning a missed day later, as practice
      Given a player who won the daily deals of 10, 12 December
      When they win the daily deal of 11 December as practice on 12 December
      Then their daily streak is 1
      And 11 December shows as won later

  Rule: SOLITAIRE-2 A solo deal counts once, however often it is restarted

    Scenario: Restarting a deal and then winning it
      Given a player with a solo winning streak of 4
      When they start a deal, restart it and win it
      Then their solo winning streak is 5
      And 1 more solo game counts as played

    Scenario: Playing a deal again after winning it
      Given a player with a solo winning streak of 4
      When they win a deal and then win the same deal again
      Then their solo winning streak is 5
      And 1 more solo game counts as played

    Scenario: Giving up on a deal
      Given a player with a solo winning streak of 4
      When they start a deal and swap it for a new one
      Then their solo winning streak is 0

  Rule: SOLITAIRE-3 Daily, Draw 1 and Draw 3 games have separate statistics

    Scenario Outline: Winning one kind of game
      Given a player with no games played
      When they win a <kind> game
      Then only their <kind> statistics show a win

      Examples:
        | kind   |
        | Daily  |
        | Draw 1 |
        | Draw 3 |
