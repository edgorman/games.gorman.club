Feature: Rooms for playing across devices

  Rule: ROOMS-1 A device sees only the room whose code it entered

    Scenario: Two games at once
      Given a room A with a host and a stage
      And a room B with a host and a stage
      When the host of room A shows "Question 1"
      Then the stage of room A shows "Question 1"
      And the stage of room B shows nothing

    Scenario Outline: Entering a code that doesn't lead to this game
      Given a room A with a host and a stage
      When a stage enters <code>
      Then it is refused because of "<reason>"

      Examples:
        | code                           | reason     |
        | a code no room has             | no-room    |
        | something that is not a code   | no-room    |
        | room A's code in another game  | other-game |

  Rule: ROOMS-2 Only the host can change what everyone sees

    Scenario Outline: Another device tries to
      Given a room A with a host and a stage
      And the host of room A shows "Question 1"
      When a <role> in room A tries to show "Answer 1"
      Then it is disconnected because of "bad-message"
      And the stage of room A shows "Question 1"

      Examples:
        | role   |
        | stage  |
        | player |

    Scenario: Whoever opens a room is its host
      When a phone opens room A
      Then it can join as the host
      And no other device can

    Scenario: A room has one host
      Given a room A with a host and a stage
      When a second host enters room A's code
      Then it is refused because of "host-taken"

  Rule: ROOMS-3 A player can change only what is their own

    Everyone sees it, but nobody else can send it for them. This is how each golfer plays their own ball.

    Scenario: Two players move at once
      Given a room A with players Ann and Bob
      When Ann moves to "the green"
      And Bob moves to "the bunker"
      Then everyone in room A sees Ann at "the green" and Bob at "the bunker"

  Rule: ROOMS-4 A device that drops out returns to where it was

    Scenario: The host's phone locks for a while
      Given a room A with a host and a stage
      And the host of room A shows "Score 3"
      When the room has gone to sleep
      And the host of room A drops out and returns
      Then it is still the host, and sees "Score 3"

    Scenario: The room fills up while the host's phone is locked
      Given a phone opens room A
      When as many devices as fit enter room A's code
      Then it can join as the host

    Scenario: The TV is turned off and on
      Given a room A with a host and a stage
      And the host of room A shows "Score 3"
      When another stage enters room A's code
      Then it sees "Score 3"

    Scenario: A player's phone loses its connection
      Given a room A with players Ann and Bob
      And Ann moves to "the green"
      When Ann drops out and returns
      Then everyone in room A sees Ann at "the green" and Bob at "nowhere"

  Rule: ROOMS-5 Rooms are limited, so that they always fit the free hosting

    Scenario Outline: How much is allowed
      When <who> tries <many> <what>
      Then <allowed> are allowed, and the next is refused because of "<reason>"

      Examples:
        | who                    | many | what                    | allowed | reason    |
        | production             | 11   | open rooms              | 10      | busy      |
        | staging                | 4    | open rooms              | 3       | busy      |
        | one home               | 6    | new rooms in an hour    | 5       | too-many  |
        | one room               | 9    | devices                 | 8       | full      |
        | one device             | 11   | messages in a second    | 10      | too-fast  |

    Scenario: A message that is too big
      Given a room A with a host and a stage
      When the host of room A shows 17 KB of text
      Then it is disconnected because of "too-big"

    Scenario: Finishing makes space for another room
      Given production has as many rooms open as it can
      When the host of one ends it
      Then its devices are told that it "ended"
      And another room can be opened

    Scenario: Nobody has used a room for a while
      Given rooms close after 1 second without use
      And a room A with a host and a stage
      When 2 seconds pass
      Then its devices are told that it "ended"

    Scenario: A room that is used can't stay open for ever
      Given rooms close 2 seconds after opening
      And a room A with a host and a stage
      When the host of room A keeps using it for 3 seconds
      Then its devices are told that it "ended"

    Scenario Outline: A room for a game that lasts for days
      Given rooms close after 1 second without use, or 60 seconds for a game that lasts for days
      And a room A for a game that lasts for days, with <players>
      When 2 seconds pass
      Then the room is <state>

      Examples:
        | players             | state  |
        | a host and a friend | open   |
        | only a host         | closed |

    Scenario: Games that last for days don't take the other games' rooms
      Given production has as many rooms for games that last for days as it can
      Then another room can be opened

  Rule: ROOMS-6 Another website can't use the rooms

    Scenario: Another site asks for a room
      When a page on "https://elsewhere.example" asks for a room
      Then the answer is 403

  Rule: ROOMS-7 Asking for a random round joins one that is open, or starts one

    There are no codes to share and nobody is in charge. This is how strangers play golf together.

    Scenario: Somebody is already playing
      Given Ann is in a random round
      When Bob asks for a random round
      Then Bob is in the same round as Ann

    Scenario: Two players ask at the same moment
      When Ann and Bob ask for a random round together
      Then Bob is in the same round as Ann

    Scenario Outline: The open round can't take Bob
      Given Ann is in a random round
      And <reason>
      When Bob asks for a random round
      Then Bob is in another round than Ann

      Examples:
        | reason                            |
        | it has as many players as fit     |
        | it is too old to take newcomers   |
        | Bob has just finished that round  |
        | Bob is playing a different game   |

    Scenario Outline: Coming back to a round that takes no newcomers
      Given Ann is in a random round
      And <reason>
      When Ann drops out of the round and returns
      Then Ann is in the same round as before

      Examples:
        | reason                            |
        | it has as many players as fit     |
        | it is too old to take newcomers   |

    Scenario: A full round keeps the place of a player who has dropped out
      Given Ann is in a random round
      And it has as many players as fit
      When Ann drops out
      And a new player tries to join Ann's round
      Then it is refused because of "full"

    Scenario Outline: Nobody can take charge of a random round, or only watch it
      Given Ann is in a random round
      When a new <role> tries to join Ann's round
      Then it is refused because of "bad-message"

      Examples:
        | role  |
        | host  |
        | stage |

    Scenario: Everyone has gone
      Given empty rounds close after 1 second
      And Ann is in a random round
      When Ann drops out
      And 2 seconds pass
      Then Ann can't return, because of "no-room"

    Scenario: Only one of two players has gone
      Given empty rounds close after 1 second
      And Ann is in a random round
      And Bob is in Ann's round
      When Ann drops out
      And 2 seconds pass
      Then Ann can return

    Scenario: A player leaves for good
      Given Ann is in a random round
      And Bob is in Ann's round
      And Ann has moved to "the green"
      When Ann leaves
      Then Bob no longer sees Ann
