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

  Rule: FRIENDS-3 A game that lasts for days goes on while the host is away

    Other games wait for the host, whose phone runs them.

    Scenario Outline: The host's phone is locked during a game
      Given a room where friends are playing <game>
      When the host's phone is locked
      Then the friend is <told>

      Examples:
        | game                       | told                        |
        | a game that lasts for days | not told to wait            |
        | any other game             | told to wait for the host   |
