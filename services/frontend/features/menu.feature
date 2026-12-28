Feature: The menu a game opens to

  Rule: MENU-1 Every game opens to a menu with Daily, Solo and Multiplayer

    A mode that isn't ready still shows, so that players know it is coming, but it can't be chosen.

    Scenario Outline: Choosing how to play
      Given a game that has opened to its menu
      When someone chooses <mode>
      Then they get <result>

      Examples:
        | mode        | result         |
        | Daily       | the daily game |
        | Solo        | a solo game    |
        | Multiplayer | the menu       |

    Scenario: Choosing Multiplayer in a game that has it
      Given a game with multiplayer that has opened to its menu
      When someone chooses Multiplayer
      Then they get a game with others
