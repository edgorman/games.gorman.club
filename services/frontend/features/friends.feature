Feature: Playing with friends

  Rule: FRIENDS-1 Only the host starts a game, or plays again

    Whoever starts a room is its host, and plays too. Friends join it with its code.

    Scenario Outline: In a room that is waiting
      Given a room with a host and a friend
      When the <who> looks at the waiting room
      Then starting the game is <start>

      Examples:
        | who    | start       |
        | host   | offered     |
        | friend | not offered |

  Rule: FRIENDS-2 A big screen only watches

    Scenario: A big screen in a room that is waiting
      Given a room with a host and a friend
      When a big screen joins
      Then it isn't one of the players
